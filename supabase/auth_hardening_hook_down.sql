-- ============================================================================
-- NoVemore PR 6.1 — Auth Hardening (Nhánh B) ROLLBACK (DOWN)
-- Thứ tự rollback cứng: Dashboard (tắt Hook) -> chạy SQL DOWN này -> App
-- ============================================================================

begin;

revoke execute on function public.auth_before_user_created(jsonb) from supabase_auth_admin;
drop function if exists public.auth_before_user_created(jsonb);

commit;
