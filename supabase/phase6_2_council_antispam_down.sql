-- ============================================================================
-- NoVemore PR 6.2 — Chống spam Hội đồng tư vấn (Symmetric DOWN)
-- Thứ tự rollback bắt buộc: DB trước -> App sau.
-- Khớp 1-1 toàn bộ object tạo bởi supabase/phase6_2_council_antispam.sql.
-- ============================================================================

begin;

drop trigger if exists council_comments_antispam on public.council_comments;
drop trigger if exists council_posts_antispam on public.council_posts;

drop function if exists public.enforce_council_antispam();

alter table public.council_comments drop constraint if exists council_comments_content_len;
alter table public.council_posts drop constraint if exists council_posts_content_len;
alter table public.council_posts drop constraint if exists council_posts_title_len;
alter table public.council_posts drop constraint if exists council_posts_likes_nonneg;

drop index if exists public.council_rate_limits_last_at_idx;
drop table if exists public.council_rate_limits;

drop function if exists public.council_trim(text);

commit;
