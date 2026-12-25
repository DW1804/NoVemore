-- ============================================================================
-- NoVemore PR 6.1 — Auth Hardening (Nhánh B)
-- Postgres Auth Hook: Before User Created (fail-closed, chỉ allow 'google')
-- Tham chiếu Supabase Docs: Before User Created Hook payload
--   event->'user'->'app_metadata'->>'provider'
--   event->'user'->'app_metadata'->'providers'
--   Allow: return '{}'::jsonb
--   Reject: return {"error":{"http_code":403,"message":"..."}}
-- LƯU Ý: Trước khi bật trên Dashboard Staging, đối chiếu nút Docs tại
--   Authentication -> Hooks để xác nhận lại payload của bản Supabase hiện hành.
-- ============================================================================

begin;

create or replace function public.auth_before_user_created(event jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_app_meta jsonb;
  v_provider text;
  v_providers jsonb;
begin
  v_app_meta := event->'user'->'app_metadata';
  v_provider := v_app_meta->>'provider';
  v_providers := v_app_meta->'providers';

  if v_provider is not distinct from 'google'
     and (
       v_providers is null
       or (
         pg_catalog.jsonb_typeof(v_providers) = 'array'
         and pg_catalog.jsonb_array_length(v_providers) = 1
         and (v_providers->>0) is not distinct from 'google'
       )
     )
  then
    return '{}'::jsonb;
  end if;

  return pg_catalog.jsonb_build_object(
    'error',
    pg_catalog.jsonb_build_object(
      'http_code', 403,
      'message', 'Hiện tại hệ thống chỉ cho phép tạo tài khoản mới bằng Google.'
    )
  );
end;
$$;

revoke execute on function public.auth_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.auth_before_user_created(jsonb) to supabase_auth_admin;

commit;
