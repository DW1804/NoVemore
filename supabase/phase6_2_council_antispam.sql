-- ============================================================================
-- NoVemore PR 6.2 — Chống spam Hội đồng tư vấn (Idempotent UP)
-- PostgreSQL 15+. Chạy sau supabase/schema.sql.
-- Rollback đối xứng: supabase/phase6_2_council_antispam_down.sql
-- Thứ tự rollback bắt buộc: DB trước -> App sau.
-- ============================================================================

begin;

-- 1. Kiểm tra dữ liệu likes_count hiện có trước khi thêm CHECK (tránh NOT VALID)
do $$
begin
  if exists (select 1 from public.council_posts where likes_count < 0) then
    raise exception 'Tồn tại council_posts.likes_count < 0; vui lòng kiểm tra dữ liệu trước khi chạy migration.';
  end if;
end $$;

-- 2. ECMAScript trim. Inline in CHECK to avoid granting EXECUTE to clients.
create or replace function public.council_trim(input text)
returns text
language sql
immutable
as $$
  select pg_catalog.btrim(coalesce(input, ''), E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff');
$$;

revoke execute on function public.council_trim(text) from public, anon, authenticated;

-- Reject legacy violations without rewriting user content.
do $$
begin
  if exists (select from public.council_posts
             where char_length(public.council_trim(title)) not between 1 and 150
                or char_length(public.council_trim(content)) not between 1 and 2000) then
    raise exception 'Invalid legacy council_posts title or content';
  end if;
  if exists (select from public.council_comments
             where char_length(public.council_trim(content)) not between 1 and 1000) then
    raise exception 'Invalid legacy council_comments content';
  end if;
end $$;

-- 3. Bảng trạng thái rate limit tách riêng (chống xóa-bài-để-reset-hạn-mức)
create table if not exists public.council_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('post', 'comment')),
  last_at timestamptz not null,
  window_started_at timestamptz not null,
  window_count integer not null check (window_count >= 1),
  primary key (user_id, action)
);

create index if not exists council_rate_limits_last_at_idx
  on public.council_rate_limits(last_at desc);

alter table public.council_rate_limits enable row level security;
revoke all on public.council_rate_limits from public, anon, authenticated;

-- 4. Ràng buộc CHECK VALID (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'council_posts_likes_nonneg' and conrelid = 'public.council_posts'::regclass
  ) then
    alter table public.council_posts
      add constraint council_posts_likes_nonneg check (likes_count >= 0);
  end if;

  alter table public.council_posts drop constraint if exists council_posts_title_len;
  alter table public.council_posts
      add constraint council_posts_title_len
      check (pg_catalog.char_length(pg_catalog.btrim(coalesce(title, ''), E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')) between 1 and 150);
  alter table public.council_posts drop constraint if exists council_posts_content_len;
  alter table public.council_posts
      add constraint council_posts_content_len
      check (pg_catalog.char_length(pg_catalog.btrim(coalesce(content, ''), E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')) between 1 and 2000);
  alter table public.council_comments drop constraint if exists council_comments_content_len;
  alter table public.council_comments
      add constraint council_comments_content_len
      check (pg_catalog.char_length(pg_catalog.btrim(coalesce(content, ''), E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')) between 1 and 1000);
end $$;

-- 5. Trigger function chống spam nguyên tử (cooldown + trần theo cửa sổ) & khóa author_id/created_at
create or replace function public.enforce_council_antispam()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_uid uuid := auth.uid();
  v_action text;
  v_cooldown_sec integer;
  v_window_sec integer := 3600;
  v_window_limit integer;
  v_title text;
  v_content text;
  v_now timestamptz;
  v_rec public.council_rate_limits%rowtype;
  v_wait integer;
begin
  if tg_op = 'UPDATE' then
    if new.author_id is distinct from old.author_id
       or new.created_at is distinct from old.created_at then
      raise exception using
        errcode = '42501',
        message = 'Không được phép thay đổi tác giả hoặc thời điểm tạo.';
    end if;
    return new;
  end if;

  -- Miễn trừ seed chặt hơn auth.uid() IS NULL: chỉ cho role quản trị DB/service_role
  if v_uid is null then
    if session_user in ('postgres', 'service_role', 'supabase_admin')
       -- SECURITY DEFINER changes current_role. SET ROLE is checked by PostgreSQL.
       and pg_catalog.current_setting('role') in ('none', 'postgres', 'service_role', 'supabase_admin') then
      return new;
    end if;
    raise exception using
      errcode = '42501',
      message = 'Vui lòng đăng nhập để đăng bài hoặc bình luận.';
  end if;

  if tg_table_name = 'council_posts' then
    v_action := 'post';
    v_cooldown_sec := 30;
    v_window_limit := 5;
    v_title := public.council_trim(new.title);
    v_content := public.council_trim(new.content);

    if pg_catalog.char_length(v_title) = 0 then
      raise exception using errcode = 'NV400', message = 'Tiêu đề không được để trống.';
    end if;
    if pg_catalog.char_length(v_title) > 150 then
      raise exception using errcode = 'NV400', message = 'Tiêu đề tối đa 150 ký tự.';
    end if;
    if pg_catalog.char_length(v_content) = 0 then
      raise exception using errcode = 'NV400', message = 'Nội dung không được để trống.';
    end if;
    if pg_catalog.char_length(v_content) > 2000 then
      raise exception using errcode = 'NV400', message = 'Nội dung tối đa 2000 ký tự.';
    end if;

    new.title := v_title;
    new.content := v_content;
  else
    v_action := 'comment';
    v_cooldown_sec := 10;
    v_window_limit := 15;
    v_content := public.council_trim(new.content);

    if pg_catalog.char_length(v_content) = 0 then
      raise exception using errcode = 'NV400', message = 'Bình luận không được để trống.';
    end if;
    if pg_catalog.char_length(v_content) > 1000 then
      raise exception using errcode = 'NV400', message = 'Bình luận tối đa 1000 ký tự.';
    end if;

    new.content := v_content;
  end if;

  -- Khóa giao dịch theo (user_id, action) chống race condition
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_uid::text || ':' || v_action, 0)
  );

  -- Measure cooldown at lock acquisition, not before waiting for another transaction.
  v_now := pg_catalog.clock_timestamp();

  select * into v_rec
  from public.council_rate_limits
  where user_id = v_uid and action = v_action
  for update;

  if found then
    -- Điều kiện 1: Cooldown giữa 2 lượt liên tiếp
    v_wait := pg_catalog.ceil(
      v_cooldown_sec - extract(epoch from (v_now - v_rec.last_at))
    )::integer;
    if v_rec.window_count >= v_window_limit then
      v_wait := greatest(v_wait, pg_catalog.ceil(
        v_window_sec - extract(epoch from (v_now - v_rec.window_started_at))
      )::integer);
    end if;
    if v_wait > 0 then
      raise exception using
        errcode = 'NV429',
        message = format('Bạn thao tác quá nhanh. Vui lòng chờ %s giây.', v_wait),
        detail = format('retry_after=%s', v_wait);
    end if;

    -- Điều kiện 2: Trần theo cửa sổ 60 phút
    if (v_now - v_rec.window_started_at) < pg_catalog.make_interval(secs => v_window_sec) then
      update public.council_rate_limits
      set last_at = v_now,
          window_count = v_rec.window_count + 1
      where user_id = v_uid and action = v_action;
    else
      update public.council_rate_limits
      set last_at = v_now,
          window_started_at = v_now,
          window_count = 1
      where user_id = v_uid and action = v_action;
    end if;
  else
    insert into public.council_rate_limits (user_id, action, last_at, window_started_at, window_count)
    values (v_uid, v_action, v_now, v_now, 1)
    on conflict (user_id, action) do update
      set last_at = excluded.last_at,
          window_started_at = excluded.window_started_at,
          window_count = 1;
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_council_antispam() from public, anon, authenticated;

-- 6. Triggers BEFORE INSERT OR UPDATE (chặn trước AFTER INSERT score_event nên không cộng +5 điểm)
drop trigger if exists council_posts_antispam on public.council_posts;
create trigger council_posts_antispam
  before insert or update on public.council_posts
  for each row execute function public.enforce_council_antispam();

drop trigger if exists council_comments_antispam on public.council_comments;
create trigger council_comments_antispam
  before insert or update on public.council_comments
  for each row execute function public.enforce_council_antispam();

commit;
