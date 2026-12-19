begin;
-- ============================================================================
-- NoVemore Supabase Database Schema, RLS Policies, Triggers & RPC Functions
-- Target: Phase 4, T1–T7
-- ============================================================================

-- 0. Extensions
-- gen_random_uuid is built into PostgreSQL 13+.

-- ============================================================================
-- 1. TABLES DEFINITION
-- ============================================================================

-- Table: couples
create table if not exists public.couples (
    id uuid primary key default gen_random_uuid(),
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
    id uuid primary key default gen_random_uuid(),
    couple_id uuid references public.couples(id) on delete cascade not null,
    title text not null,
    is_completed boolean default false not null,
    completed_by uuid references auth.users(id) on delete set null,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: tarot_sessions
create table if not exists public.tarot_sessions (
    id uuid primary key default gen_random_uuid(),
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
    id uuid primary key default gen_random_uuid(),
    user_id uuid references auth.users(id) on delete cascade,
    couple_id uuid references public.couples(id) on delete cascade,
    cards_completed integer default 0 not null,
    photo_strips_created integer default 0 not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null,
    constraint unique_user_couple_counter unique (user_id, couple_id)
);

-- Table: council_posts
create table if not exists public.council_posts (
    id uuid primary key default gen_random_uuid(),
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
    id uuid primary key default gen_random_uuid(),
    post_id uuid references public.council_posts(id) on delete cascade not null,
    author_id uuid references auth.users(id) on delete cascade not null,
    content text not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Table: council_likes
create table if not exists public.council_likes (
    id uuid primary key default gen_random_uuid(),
    post_id uuid references public.council_posts(id) on delete cascade not null,
    user_id uuid references auth.users(id) on delete cascade not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    constraint unique_post_user_like unique (post_id, user_id)
);
-- ============================================================================
-- 2. SECURITY DEFINER HELPER FUNCTIONS & TRIGGERS
-- ============================================================================

create or replace function public.get_my_couple_id()
returns uuid
language sql
security definer set search_path = pg_catalog, public
stable
as $$
    select c.id from public.profiles p join public.couples c on c.id=p.couple_id
    where p.id=auth.uid() and auth.uid() in(c.partner_a_id,c.partner_b_id) and c.status <> 'dissolved';
$$;

create or replace function public.generate_invite_code()
returns varchar
language plpgsql
security definer set search_path = pg_catalog, public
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
security definer set search_path = pg_catalog, public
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
security definer set search_path = pg_catalog, public
as $$
declare
    target_couple record;
    caller_id uuid := auth.uid();
    caller_couple_id uuid;
begin
    if caller_id is null then
        raise exception 'Not authenticated';
    end if;

    select couple_id into caller_couple_id from public.profiles where id = caller_id for update;
    if not found or caller_couple_id is not null then
        raise exception 'Bạn đã thuộc về một cặp đôi rồi!';
    end if;

    select * into target_couple from public.couples
    where upper(invite_code) = upper(code) and status = 'pending' for update;

    if target_couple.id is null or target_couple.partner_a_id is null then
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
        relationship_status = 'in_relationship'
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
security definer set search_path = pg_catalog, public
as $$
declare
    caller_id uuid := auth.uid();
    my_couple_id uuid;
begin
    if caller_id is null then
        raise exception 'Not authenticated';
    end if;

    select couple_id into my_couple_id from public.profiles where id = caller_id for update;
    if my_couple_id is null then
        raise exception 'Bạn hiện không ở trong cặp đôi nào.';
    end if;

    update public.couples
    set status = 'dissolved'
    where id = my_couple_id;

    update public.profiles
    set couple_id = null,
        relationship_status = 'single'
    where couple_id = my_couple_id;

    return jsonb_build_object(
        'success', true,
        'message', 'Đã hủy ghép đôi thành công.'
    );
end;
$$;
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

drop policy if exists "Profiles are viewable by authenticated users" on public.profiles;
create policy "Profiles are viewable by authenticated users" on public.profiles for select to authenticated using (id=auth.uid() or couple_id=public.get_my_couple_id());
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Users can insert their own profile" on public.profiles;

drop policy if exists "Couples are viewable by partners or pending creators" on public.couples;
create policy "Couples are viewable by partners or pending creators" on public.couples for select to authenticated using(id=public.get_my_couple_id());
drop policy if exists "Users can create a couple record" on public.couples;
drop policy if exists "Partners can update their couple" on public.couples;
create policy "Partners can update their couple" on public.couples for update to authenticated using(id=public.get_my_couple_id());


drop policy if exists "Checklist items viewable by couple members" on public.checklist_items;
create policy "Checklist items viewable by couple members" on public.checklist_items for select to authenticated using (couple_id = public.get_my_couple_id());
drop policy if exists "Checklist items insertable by couple members" on public.checklist_items;
create policy "Checklist items insertable by couple members" on public.checklist_items for insert to authenticated with check (created_by=auth.uid() and not is_completed and completed_by is null and couple_id = public.get_my_couple_id());
drop policy if exists "Checklist items updatable by couple members" on public.checklist_items;
create policy "Checklist items updatable by couple members" on public.checklist_items for update to authenticated using (couple_id = public.get_my_couple_id()) with check (((is_completed and completed_by=auth.uid()) or (not is_completed and completed_by is null)) and couple_id = public.get_my_couple_id());
drop policy if exists "Checklist items deletable by couple members" on public.checklist_items;
create policy "Checklist items deletable by couple members" on public.checklist_items for delete to authenticated using (couple_id = public.get_my_couple_id());

drop policy if exists "Tarot sessions viewable by owner or partner" on public.tarot_sessions;
create policy "Tarot sessions viewable by owner or partner" on public.tarot_sessions for select to authenticated using ((user_id=auth.uid() and couple_id is null) or (couple_id is not null and couple_id = public.get_my_couple_id()));
drop policy if exists "Tarot sessions insertable by user" on public.tarot_sessions;
create policy "Tarot sessions insertable by user" on public.tarot_sessions for insert to authenticated with check (user_id = auth.uid() and (couple_id is null or couple_id=public.get_my_couple_id()));
drop policy if exists "Tarot sessions deletable by owner" on public.tarot_sessions;
create policy "Tarot sessions deletable by owner" on public.tarot_sessions for delete to authenticated using (user_id=auth.uid() and (couple_id is null or couple_id=public.get_my_couple_id()));

drop policy if exists "Activity counters viewable by user or couple" on public.activity_counters;
create policy "Activity counters viewable by user or couple" on public.activity_counters for select to authenticated using (user_id = auth.uid() or (couple_id is not null and couple_id = public.get_my_couple_id()));
drop policy if exists "Activity counters insertable/updatable by user" on public.activity_counters;
drop policy if exists "Activity counters updatable by user" on public.activity_counters;

drop policy if exists "Council posts viewable by all authenticated" on public.council_posts;
drop policy if exists "Council posts insertable by author" on public.council_posts;
create policy "Council posts insertable by author" on public.council_posts for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "Council posts updatable by author" on public.council_posts;
drop policy if exists "Council posts deletable by author" on public.council_posts;

drop policy if exists "Council comments viewable by all authenticated" on public.council_comments;
drop policy if exists "Council comments insertable by author" on public.council_comments;
create policy "Council comments insertable by author" on public.council_comments for insert to authenticated with check (author_id = auth.uid());
drop policy if exists "Council comments deletable by author" on public.council_comments;

drop policy if exists "Council likes viewable by all authenticated" on public.council_likes;
create policy "Council likes viewable by all authenticated" on public.council_likes for select to authenticated using (user_id=auth.uid());
drop policy if exists "Council likes insertable by user" on public.council_likes;
create policy "Council likes insertable by user" on public.council_likes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Council likes deletable by user" on public.council_likes;
create policy "Council likes deletable by user" on public.council_likes for delete to authenticated using (user_id = auth.uid());

alter table public.profiles drop constraint if exists profiles_relationship_status_check;
alter table public.profiles add constraint profiles_relationship_status_check
 check(relationship_status in ('single','searching','in_relationship','engaged','married','complicated'));

create or replace function public.create_pending_couple(started date)
returns public.couples language plpgsql security definer set search_path=pg_catalog as $$
declare c public.couples;
begin
 perform 1 from public.profiles where id=auth.uid() and couple_id is null for update;
 if not found then raise exception 'Không thể tạo cặp đôi'; end if;
 insert into public.couples(partner_a_id,invite_code,start_date)
 values(auth.uid(),public.generate_invite_code(),coalesce(started,current_date)) returning * into c;
 update public.profiles set couple_id=c.id,relationship_status='in_relationship' where id=auth.uid();
 return c;
end $$;

alter table public.couples add column if not exists checklist_initialized boolean not null default false;
create or replace function public.seed_tasks() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if not exists(select from public.checklist_items where couple_id=new.id) then
 insert into public.checklist_items(couple_id,created_by,title)
 select new.id,new.partner_a_id,unnest(array['Nấu một bữa tối cùng nhau','Đi dạo 30 phút không dùng điện thoại',
 'Viết 3 điều mình thích ở đối phương','Cùng xem lại những bức ảnh đầu tiên',
 'Chọn một bài hát làm "bài hát của hai đứa"','Nhắn cho nhau một lời cảm ơn trong ngày']);
 end if;
 update public.couples set checklist_initialized=true where id=new.id;
 return new;
end $$;
drop trigger if exists seed_tasks on public.couples;
create trigger seed_tasks after insert or update of checklist_initialized on public.couples
 for each row when(not new.checklist_initialized) execute function public.seed_tasks();
update public.couples set checklist_initialized=false where not checklist_initialized and status<>'dissolved';

create or replace function public.record_activity(kind text) returns void
language plpgsql security definer set search_path=pg_catalog as $$
declare cid uuid; counter uuid;
begin
 if kind is null or kind not in ('card','photo') then raise exception 'Invalid activity'; end if;
 select couple_id into cid from public.profiles where id=auth.uid() for update;
 if not found then raise exception 'Login required'; end if;
 select id into counter from public.activity_counters where user_id=auth.uid() and couple_id is not distinct from cid limit 1;
 if counter is null then
 insert into public.activity_counters(user_id,couple_id) values(auth.uid(),cid) returning id into counter;
 end if;
 update public.activity_counters set cards_completed=cards_completed+(kind='card')::int,
 photo_strips_created=photo_strips_created+(kind='photo')::int,updated_at=now() where id=counter;
 update public.couples set intimacy_points=intimacy_points+10 where id=cid and status<>'dissolved';
end $$;

create or replace function public.score_event() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare delta int; cid uuid;
begin
 if tg_table_name='checklist_items' then
 cid=old.couple_id;
 delta=5*(case when tg_op='DELETE' then 0 else new.is_completed::int end-old.is_completed::int);
 elsif tg_table_name='tarot_sessions' then
 cid=new.couple_id; delta=8;
 else
 cid=public.get_my_couple_id(); delta=5;
 end if;
 update public.couples set intimacy_points=greatest(0,intimacy_points+delta) where id=cid and status<>'dissolved';
 return null;
end $$;
drop trigger if exists task_score on public.checklist_items;
create trigger task_score after update of is_completed or delete on public.checklist_items for each row execute function public.score_event();
drop trigger if exists tarot_score on public.tarot_sessions;
create trigger tarot_score after insert on public.tarot_sessions for each row execute function public.score_event();

alter table public.council_comments add column if not exists is_anonymous boolean not null default false;
create table if not exists public.council_helpful(
 comment_id uuid references public.council_comments on delete cascade,
 user_id uuid references auth.users on delete cascade,
 primary key(comment_id,user_id)
);
alter table public.council_helpful enable row level security;
drop policy if exists own_vote on public.council_helpful;
create policy own_vote on public.council_helpful for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Only the projected fields are available to readers.
create or replace view public.council_feed with (security_barrier=true) as
select p.id,p.title,p.content,p.group_category as "group",string_to_array(p.topic_tag,'|') tags,
 p.created_at as "createdAt",
 case when p.is_anonymous then 'Thành viên ẩn danh' else a.display_name end author,
 (select count(*) from public.council_likes l where l.post_id=p.id) as "likesCount",
 exists(select from public.council_likes l where l.post_id=p.id and l.user_id=auth.uid()) liked,
 coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'content',c.content,'createdAt',c.created_at,
 'author',case when c.is_anonymous then 'Thành viên ẩn danh' else b.display_name end,
 'helpfulCount',(select count(*) from public.council_helpful h where h.comment_id=c.id),
 'helpful',exists(select from public.council_helpful h where h.comment_id=c.id and h.user_id=auth.uid()))
 order by c.created_at) from public.council_comments c left join public.profiles b on b.id=c.author_id
 where c.post_id=p.id),'[]'::jsonb) comments
from public.council_posts p left join public.profiles a on a.id=p.author_id where auth.uid() is not null;

drop trigger if exists post_score on public.council_posts;
create trigger post_score after insert on public.council_posts for each row execute function public.score_event();
drop trigger if exists comment_score on public.council_comments;
create trigger comment_score after insert on public.council_comments for each row execute function public.score_event();
create index if not exists comments_by_post on public.council_comments(post_id);
create index if not exists tasks_by_couple on public.checklist_items(couple_id);
create index if not exists tarot_by_user on public.tarot_sessions(user_id,created_at desc);
revoke all on public.council_posts,public.council_comments,public.council_feed,public.leaderboard_view from public,anon,authenticated;
grant select on public.council_feed,public.leaderboard_view to authenticated;
grant insert(author_id,title,content,group_category,topic_tag,is_anonymous) on public.council_posts to authenticated;
grant insert(post_id,author_id,content,is_anonymous) on public.council_comments to authenticated;
-- Pair membership and counters change only through the authenticated RPCs.
revoke all on public.profiles,public.couples,public.checklist_items,public.tarot_sessions,
 public.activity_counters,public.council_likes,public.council_helpful from public,anon,authenticated;
grant select on public.profiles,public.couples,public.checklist_items,public.tarot_sessions,
 public.activity_counters,public.council_likes,public.council_helpful to authenticated;
grant update(display_name,avatar_url,relationship_status) on public.profiles to authenticated;
grant update(start_date) on public.couples to authenticated;
grant insert(couple_id,title,created_by),update(is_completed,completed_by),delete on public.checklist_items to authenticated;
grant insert(user_id,couple_id,question,spread_type,cards_json,reading_text),delete on public.tarot_sessions to authenticated;
grant insert,delete on public.council_likes,public.council_helpful to authenticated;

revoke execute on function public.generate_invite_code(),public.handle_new_user(),public.seed_tasks(),
 public.score_event() from public,anon,authenticated;
revoke execute on function public.get_my_couple_id(),public.join_couple_by_code(text),public.unpair_couple(),
 public.record_activity(text),public.create_pending_couple(date) from public,anon;
grant execute on function public.get_my_couple_id(),public.join_couple_by_code(text),public.unpair_couple(),
 public.record_activity(text),public.create_pending_couple(date) to authenticated;
commit;
