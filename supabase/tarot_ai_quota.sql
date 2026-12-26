-- ============================================================================
-- Supabase Migration: Server-side AI Tarot Quota (PR 7.1)
-- ============================================================================

begin;

-- 1. Table: tarot_daily_usage
create table if not exists public.tarot_daily_usage (
    user_id uuid references auth.users(id) on delete cascade,
    usage_date date not null,
    count integer not null default 0,
    primary key (user_id, usage_date),
    constraint tarot_daily_usage_count_check check (count >= 0)
);

-- Enable RLS and revoke all access from public, anon, authenticated
alter table public.tarot_daily_usage enable row level security;
revoke all on public.tarot_daily_usage from public, anon, authenticated;

-- 2. RPC Function: consume_tarot_quota
create or replace function public.consume_tarot_quota(p_user_id uuid, p_limit integer default 3)
returns jsonb
language plpgsql
security definer set search_path = public, pg_temp
as $$
declare
    v_date date := timezone('Asia/Ho_Chi_Minh', now())::date;
    v_limit integer := coalesce(p_limit, 3);
    v_current integer;
begin
    if p_user_id is null then
        raise exception 'p_user_id is required';
    end if;

    if v_limit <= 0 then
        return jsonb_build_object(
            'allowed', false,
            'remaining_quota', 0,
            'usage_date', v_date
        );
    end if;

    -- Atomically insert or increment if below daily limit
    insert into public.tarot_daily_usage (user_id, usage_date, count)
    values (p_user_id, v_date, 1)
    on conflict (user_id, usage_date) do update
        set count = public.tarot_daily_usage.count + 1
        where public.tarot_daily_usage.count < v_limit
    returning count into v_current;

    if found then
        return jsonb_build_object(
            'allowed', true,
            'remaining_quota', greatest(0, v_limit - v_current),
            'usage_date', v_date
        );
    else
        select count into v_current
        from public.tarot_daily_usage
        where user_id = p_user_id and usage_date = v_date;

        return jsonb_build_object(
            'allowed', false,
            'remaining_quota', greatest(0, v_limit - coalesce(v_current, v_limit)),
            'usage_date', v_date
        );
    end if;
end;
$$;

-- 3. RPC Function: refund_tarot_quota
create or replace function public.refund_tarot_quota(p_user_id uuid, p_usage_date date)
returns void
language plpgsql
security definer set search_path = public, pg_temp
as $$
begin
    update public.tarot_daily_usage
    set count = greatest(count - 1, 0)
    where user_id = p_user_id
      and usage_date = p_usage_date;
end;
$$;

-- 4. Security Grants & Revocations
revoke execute on function public.consume_tarot_quota(uuid, integer) from public, anon, authenticated;
revoke execute on function public.refund_tarot_quota(uuid, date) from public, anon, authenticated;

grant execute on function public.consume_tarot_quota(uuid, integer) to service_role;
grant execute on function public.refund_tarot_quota(uuid, date) to service_role;

commit;
