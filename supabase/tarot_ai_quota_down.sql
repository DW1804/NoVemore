-- ============================================================================
-- Supabase Migration DOWN: Server-side AI Tarot Quota (PR 7.1)
-- ============================================================================

begin;

drop function if exists public.refund_tarot_quota(uuid, date);
drop function if exists public.consume_tarot_quota(uuid, integer);
drop table if exists public.tarot_daily_usage;

commit;
