-- Persistent sliding-window / lockout rate limiting for server-side actions & invite lookups.
-- Accessible strictly via service_role.

create table if not exists public.rate_limit_buckets (
  key text primary key,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz null,
  updated_at timestamptz not null default now()
);

create index if not exists rate_limit_buckets_updated_idx
  on public.rate_limit_buckets (updated_at);

alter table public.rate_limit_buckets enable row level security;
revoke all on table public.rate_limit_buckets from anon, authenticated;

create or replace function public.check_and_bump_rate_limit(
  p_key text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_block_seconds integer,
  p_consume boolean default true
)
returns table (
  allowed boolean,
  remaining integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_row public.rate_limit_buckets%rowtype;
  v_window_expired boolean;
  v_attempts integer;
begin
  if not p_consume then
    select * into v_row
    from public.rate_limit_buckets
    where key = p_key;

    if found and v_row.blocked_until is not null and v_row.blocked_until > v_now then
      return query select
        false,
        0,
        greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now)))::integer);
      return;
    end if;

    return query select true, greatest(0, p_max_attempts), 0;
    return;
  end if;

  insert into public.rate_limit_buckets (key, attempts, window_started_at, blocked_until, updated_at)
  values (p_key, 0, v_now, null, v_now)
  on conflict (key) do nothing;

  select * into v_row
  from public.rate_limit_buckets
  where key = p_key
  for update;

  if v_row.blocked_until is not null and v_row.blocked_until > v_now then
    return query select
      false,
      0,
      greatest(1, ceil(extract(epoch from (v_row.blocked_until - v_now)))::integer);
    return;
  end if;

  v_window_expired :=
    (v_row.blocked_until is not null and v_row.blocked_until <= v_now)
    or (v_row.window_started_at + make_interval(secs => greatest(1, p_window_seconds)) <= v_now);

  if v_window_expired then
    v_attempts := 1;
    update public.rate_limit_buckets
    set
      attempts = v_attempts,
      window_started_at = v_now,
      blocked_until = null,
      updated_at = v_now
    where key = p_key;

    return query select true, greatest(0, p_max_attempts - v_attempts), 0;
    return;
  end if;

  v_attempts := v_row.attempts + 1;
  if v_attempts > p_max_attempts then
    update public.rate_limit_buckets
    set
      attempts = v_attempts,
      blocked_until = v_now + make_interval(secs => greatest(1, p_block_seconds)),
      updated_at = v_now
    where key = p_key;

    return query select false, 0, greatest(1, p_block_seconds);
    return;
  end if;

  update public.rate_limit_buckets
  set
    attempts = v_attempts,
    updated_at = v_now
  where key = p_key;

  return query select true, greatest(0, p_max_attempts - v_attempts), 0;
end;
$$;

revoke all on function public.check_and_bump_rate_limit(text, integer, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.check_and_bump_rate_limit(text, integer, integer, integer, boolean)
  to service_role;
