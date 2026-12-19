-- ============================================================================
-- NoVemore Supabase Database Schema, RLS Policies, Triggers & RPC Functions
-- Target: Task T2 (Phase 4) - Part 1
-- ============================================================================

-- 0. Extensions
create extension if not exists "uuid-ossp";

-- ============================================================================
-- 1. TABLES DEFINITION
-- ============================================================================

-- Table: couples
create table if not exists public.couples (
    id uuid primary key default uuid_generate_v4(),
    partner_a_id uuid references auth.users(id) on delete set null,
    partner_b_id uuid references auth.users(id) on delete set null,
    invite_code varchar(6) unique not null,
    start_date date default current_date,
    intimacy_points integer default 0 not null,
    status varchar(20) default 'pending' check (status in ('pending', 'active', 'dissolved')) not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: profiles
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text,
    avatar_url text,
    relationship_status varchar(20) check (relationship_status in ('single', 'in_relationship', 'engaged', 'married', 'complicated')),
    couple_id uuid references public.couples(id) on delete set null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: checklist_items
create table if not exists public.checklist_items (
    id uuid primary key default uuid_generate_v4(),
    couple_id uuid references public.couples(id) on delete cascade not null,
    title text not null,
    is_completed boolean default false not null,
    completed_by uuid references auth.users(id) on delete set null,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: tarot_sessions
create table if not exists public.tarot_sessions (
    id uuid primary key default uuid_generate_v4(),
    user_id uuid references auth.users(id) on delete cascade not null,
    couple_id uuid references public.couples(id) on delete set null,
    question text,
    spread_type varchar(50) default 'single',
    cards_json jsonb not null,
    reading_text text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: activity_counters
create table if not exists public.activity_counters (
    id uuid primary key default uuid_generate_v4(),
    user_id uuid references auth.users(id) on delete cascade,
    couple_id uuid references public.couples(id) on delete cascade,
    cards_completed integer default 0 not null,
    photo_strips_created integer default 0 not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
    constraint unique_user_couple_counter unique (user_id, couple_id)
);

-- Table: council_posts
create table if not exists public.council_posts (
    id uuid primary key default uuid_generate_v4(),

-- ============================================================================
-- 2. SECURITY DEFINER HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

create or replace function public.get_my_couple_id()
returns uuid
language sql
security definer
stable
as $$
    select couple_id from public.profiles where id = auth.uid();
$$;

create or replace function public.generate_invite_code()
returns varchar
language plpgsql
security definer
as $$
declare
    chars text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    result varchar := '';
    i integer;
    exists_check boolean;
begin
    loop
        result := '';
        for i in 1..6 loop
            result := result || substr(chars, floor(random() * length(chars) + 1)::integer, 1);
        end loop;
        
        select exists(select 1 from public.couples where invite_code = result) into exists_check;
        if not exists_check then
            exit;
        end if;
    end loop;
    return result;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
declare
    extracted_name text;
    extracted_avatar text;
    metadata jsonb;
begin
    metadata := new.raw_user_meta_data;
    
    extracted_name := coalesce(
        metadata->>'full_name',
        metadata->>'name',
        initcap(split_part(new.email, '@', 1))
    );
    
    extracted_avatar := coalesce(
        metadata->>'avatar_url',
        metadata->>'picture',
        null
    );

    insert into public.profiles (id, display_name, avatar_url, relationship_status, couple_id)
    values (new.id, extracted_name, extracted_avatar, null, null)
    on conflict (id) do update set
        display_name = coalesce(public.profiles.display_name, excluded.display_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url);

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ============================================================================
-- 3. RPC FUNCTIONS FOR COUPLE PAIRING & UNPAIRING
-- ============================================================================

create or replace function public.join_couple_by_code(code text)
returns jsonb
language plpgsql
security definer
as $$
declare
    target_couple record;
    caller_id uuid := auth.uid();
    caller_couple_id uuid;
begin
    if caller_id is null then
        raise exception 'Not authenticated';
    end if;

    select couple_id into caller_couple_id from public.profiles where id = caller_id;
    if caller_couple_id is not null then
        raise exception 'Bạn đã thuộc về một cặp đôi rồi!';
    end if;

    select * into target_couple from public.couples 
    where upper(invite_code) = upper(code) and status = 'pending';

    if target_couple.id is null then
        raise exception 'Mã mời không hợp lệ hoặc đã hết hạn ghép đôi.';
    end if;

    if target_couple.partner_a_id = caller_id then
        raise exception 'Bạn không thể tự nhập mã mời do chính mình tạo ra.';
    end if;

    if target_couple.partner_b_id is not null then
        raise exception 'Cặp đôi này đã đủ thành viên.';
    end if;

    update public.couples
    set partner_b_id = caller_id,
        status = 'active'
    where id = target_couple.id;

    update public.profiles
    set couple_id = target_couple.id,
        relationship_status = coalesce(relationship_status, 'in_relationship')
    where id in (target_couple.partner_a_id, caller_id);

    return jsonb_build_object(
        'success', true,
        'couple_id', target_couple.id,
        'message', 'Ghép đôi thành công!'
    );
end;
$$;

create or replace function public.unpair_couple()
returns jsonb
language plpgsql
security definer
as $$
declare
    caller_id uuid := auth.uid();
    my_couple_id uuid;
begin
    if caller_id is null then
        raise exception 'Not authenticated';
    end if;

    select couple_id into my_couple_id from public.profiles where id = caller_id;
    if my_couple_id is null then
        raise exception 'Bạn hiện không ở trong cặp đôi nào.';
    end if;

    update public.couples
    set status = 'dissolved'
    where id = my_couple_id;

    update public.profiles
    set couple_id = null,
        relationship_status = case when id = caller_id then 'single' else relationship_status end
    where couple_id = my_couple_id;

    return jsonb_build_object(
        'success', true,
        'message', 'Đã hủy ghép đôi thành công.'
    );
end;
$$;


    author_id uuid references auth.users(id) on delete cascade not null,
    group_category varchar(50) not null,
    topic_tag varchar(50) not null,
    title text not null,
    content text not null,
    is_anonymous boolean default false not null,
    likes_count integer default 0 not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: council_comments
create table if not exists public.council_comments (
    id uuid primary key default uuid_generate_v4(),
    post_id uuid references public.council_posts(id) on delete cascade not null,
    author_id uuid references auth.users(id) on delete cascade not null,
    content text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- ============================================================================
-- 4. LEADERBOARD VIEW & RLS POLICIES
-- ============================================================================

create or replace view public.leaderboard_view as
select 
    c.id as couple_id,
    coalesce(pa.display_name, 'Partner A') || ' & ' || coalesce(pb.display_name, 'Partner B') as couple_display_name,
    pa.avatar_url as partner_a_avatar,
    pb.avatar_url as partner_b_avatar,
    c.start_date,
    (current_date - c.start_date) as days_together,
    (select count(*) from public.checklist_items ci where ci.couple_id = c.id and ci.is_completed = true) as checklist_done,
    c.intimacy_points,
    ((current_date - c.start_date) + c.intimacy_points + (select count(*) * 5 from public.checklist_items ci where ci.couple_id = c.id and ci.is_completed = true)) as total_score
from public.couples c
left join public.profiles pa on c.partner_a_id = pa.id
left join public.profiles pb on c.partner_b_id = pb.id
where c.status = 'active';

alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.checklist_items enable row level security;
alter table public.tarot_sessions enable row level security;
alter table public.activity_counters enable row level security;
alter table public.council_posts enable row level security;
alter table public.council_comments enable row level security;
alter table public.council_likes enable row level security;

create policy "Profiles are viewable by authenticated users" on public.profiles for select to authenticated using (true);
create policy "Users can update their own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users can insert their own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);

create policy "Couples are viewable by partners or pending creators" on public.couples for select to authenticated using (partner_a_id = auth.uid() or partner_b_id = auth.uid() or (status = 'pending' and partner_a_id = auth.uid()));
create policy "Users can create a couple record" on public.couples for insert to authenticated with check (partner_a_id = auth.uid());
create policy "Partners can update their couple" on public.couples for update to authenticated using (partner_a_id = auth.uid() or partner_b_id = auth.uid()) with check (partner_a_id = auth.uid() or partner_b_id = auth.uid());


-- Table: council_likes
create table if not exists public.council_likes (
    id uuid primary key default uuid_generate_v4(),
    post_id uuid references public.council_posts(id) on delete cascade not null,
    user_id uuid references auth.users(id) on delete cascade not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    constraint unique_post_user_like unique (post_id, user_id)
);


create policy "Checklist items viewable by couple members" on public.checklist_items for select to authenticated using (couple_id = public.get_my_couple_id());
create policy "Checklist items insertable by couple members" on public.checklist_items for insert to authenticated with check (couple_id = public.get_my_couple_id());
create policy "Checklist items updatable by couple members" on public.checklist_items for update to authenticated using (couple_id = public.get_my_couple_id()) with check (couple_id = public.get_my_couple_id());
create policy "Checklist items deletable by couple members" on public.checklist_items for delete to authenticated using (couple_id = public.get_my_couple_id());

create policy "Tarot sessions viewable by owner or partner" on public.tarot_sessions for select to authenticated using (user_id = auth.uid() or (couple_id is not null and couple_id = public.get_my_couple_id()));
create policy "Tarot sessions insertable by user" on public.tarot_sessions for insert to authenticated with check (user_id = auth.uid());
create policy "Tarot sessions deletable by owner" on public.tarot_sessions for delete to authenticated using (user_id = auth.uid());

create policy "Activity counters viewable by user or couple" on public.activity_counters for select to authenticated using (user_id = auth.uid() or (couple_id is not null and couple_id = public.get_my_couple_id()));
create policy "Activity counters insertable/updatable by user" on public.activity_counters for insert to authenticated with check (user_id = auth.uid());
create policy "Activity counters updatable by user" on public.activity_counters for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "Council posts viewable by all authenticated" on public.council_posts for select to authenticated using (true);
create policy "Council posts insertable by author" on public.council_posts for insert to authenticated with check (author_id = auth.uid());
create policy "Council posts updatable by author" on public.council_posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "Council posts deletable by author" on public.council_posts for delete to authenticated using (author_id = auth.uid());

create policy "Council comments viewable by all authenticated" on public.council_comments for select to authenticated using (true);
create policy "Council comments insertable by author" on public.council_comments for insert to authenticated with check (author_id = auth.uid());
create policy "Council comments deletable by author" on public.council_comments for delete to authenticated using (author_id = auth.uid());

create policy "Council likes viewable by all authenticated" on public.council_likes for select to authenticated using (true);
create policy "Council likes insertable by user" on public.council_likes for insert to authenticated with check (user_id = auth.uid());
create policy "Council likes deletable by user" on public.council_likes for delete to authenticated using (user_id = auth.uid());


-- ============================================================================
-- 5. SEED DATA (Consultative Council Posts)
-- ============================================================================

do $$
declare
    sample_author_id uuid;
begin
    select id into sample_author_id from auth.users limit 1;
    
    if sample_author_id is not null then
        insert into public.council_posts (id, author_id, group_category, topic_tag, title, content, is_anonymous, likes_count, created_at)
        values 
        ('a0000000-0000-0000-0000-000000000001', sample_author_id, 'Hẹn hò & Kỷ niệm', 'Địa điểm', 'Gợi ý quán cà phê hẹn hò lãng mạn view ngắm hoàng hôn ở quận 3?', 'Chào mọi người, tuần tới là kỷ niệm 2 năm yêu nhau của tụi mình. Ai biết quán cafe nào không gian ấm cúng, nhạc nhẹ nhàng và ngắm hoàng hôn đẹp ở khu vực quận 3 TP.HCM thì giới thiệu cho mình với nhé!', false, 12, now() - interval '2 days'),
        ('a0000000-0000-0000-0000-000000000002', sample_author_id, 'Tâm sự & Gỡ rối', 'Giao tiếp', 'Làm sao để cân bằng giữa thời gian cho người yêu và sự nghiệp cá nhân?', 'Mình và người yêu dạo này khá bận rộn với công việc riêng, ít thời gian gặp nhau hơn khiến cả hai bắt đầu có cảm giác xa cách. Có cặp đôi nào từng trải qua giai đoạn này chưa, cho mình xin vài lời khuyên vượt qua với.', true, 24, now() - interval '3 days'),
        ('a0000000-0000-0000-0000-000000000003', sample_author_id, 'Quà tặng & Bất ngờ', 'Sinh nhật', 'Tư vấn món quà handmade ý nghĩa tặng bạn trai nhân dịp sinh nhật 25 tuổi', 'Bạn trai mình không thích đồ hiệu hay quà đắt tiền, anh ấy thích những gì mang tính kỷ niệm và thực tế. Mình đang định làm một album ảnh thanh xuân kèm bánh kem tự nướng, không biết có ổn không nhỉ?', false, 18, now() - interval '4 days'),
        ('a0000000-0000-0000-0000-000000000004', sample_author_id, 'Bếp nhà yêu thương', 'Nấu ăn', 'Công thức món mì Ý sốt kem nấm truffle siêu đơn giản tại nhà cho buổi tối hẹn hò', 'Tối Chủ Nhật này tụi mình tính đổi gió tự nấu ăn thay vì ra nhà hàng. Mình dự định làm mì Ý sốt kem nấm. Bạn nào có bí quyết làm sốt sánh mịn không bị ngấy chia sẻ cho mình nhé!', false, 31, now() - interval '5 days'),
        ('a0000000-0000-0000-0000-000000000005', sample_author_id, 'Du lịch đôi', 'Đà Lạt', 'Lịch trình khám phá Đà Lạt 3N2Đ cho cặp đôi thích sự yên bình, ít xô bồ', 'Tụi mình sắp đi Đà Lạt vào tháng tới nhưng không thích các điểm check-in quá đông đúc. Ai có list quán cà phê ẩn mình, đồi thông yên tĩnh hoặc homestay view săn mây đẹp cho mình xin info với ạ.', false, 45, now() - interval '6 days'),
        ('a0000000-0000-0000-0000-000000000006', sample_author_id, 'Tâm sự & Gỡ rối', 'Tài chính', 'Quan điểm về việc sòng phẳng hay chung tiền khi đi hẹn hò của các cặp đôi trẻ', 'Tụi mình yêu nhau được gần 1 năm và thường chia đôi các khoản đi ăn chơi. Gần đây có vài ý kiến trái chiều từ bạn bè xung quanh bảo con trai nên chủ động lo hết. Mọi người nghĩ sao về vấn đề này?', true, 52, now() - interval '7 days'),
        ('a0000000-0000-0000-0000-000000000007', sample_author_id, 'Hẹn hò & Kỷ niệm', 'Boardgame', 'Gợi ý các tựa game thẻ bài / boardgame hay chơi cực vui cho 2 người', 'Ngoài mấy trò rút gỗ quen thuộc thì các cặp đôi hay chơi game gì vào cuối tuần ở quán cà phê boardgame vậy ạ? Cho mình xin vài cái tên dễ chơi, cười thả ga nhé.', false, 15, now() - interval '8 days'),
        ('a0000000-0000-0000-0000-000000000008', sample_author_id, 'Quà tặng & Bất ngờ', 'Kỷ niệm', 'Hộp thời gian (Time Capsule) - Ý tưởng lưu giữ ký tình yêu cực lãng mạn', 'Mình vừa làm một chiếc hộp kỷ niệm bỏ vô đó vé xem phim đầu tiên, bức thư viết tay và vài món đồ nhỏ, hẹn 5 năm sau mở lại. Thấy rất ý nghĩa nên đem lên khoe và gợi ý cho ai thích lãng mạn nè!', false, 39, now() - interval '9 days')
    on conflict (id) do nothing;
    end if;
end;
$$;
