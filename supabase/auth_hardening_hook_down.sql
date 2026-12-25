-- ============================================================================
-- NoVemore PR 6.1 — Auth Hardening (Nhánh B) ROLLBACK (DOWN)
-- Thứ tự rollback cứng: Dashboard (tắt Hook) -> chạy SQL DOWN này -> App
-- ============================================================================

begin;

-- DROP cũng xóa các quyền gắn với hàm; chạy DOWN lần nữa vẫn an toàn.
drop function if exists public.auth_before_user_created(jsonb);

commit;
