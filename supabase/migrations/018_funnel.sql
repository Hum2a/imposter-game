-- How many visits turn into players, by where they came from (PRJ-1929).
-- Daily totals only: no player, device, room, address or word is ever sent or kept.

create table public.funnel_daily (
  day date not null default ((now() at time zone 'utc')::date),
  step text not null check (step in ('visit', 'return', 'lobby', 'start', 'finish', 'rematch')),
  source text not null check (source in ('direct', 'link', 'qr', 'share', 'tables', 'replay', 'profile')),
  total bigint not null default 0,
  primary key (day, step, source)
);

alter table public.funnel_daily enable row level security;
revoke all on public.funnel_daily from public, anon, authenticated;

comment on table public.funnel_daily is
  'Anonymous daily totals. Written only by count_step. Anybody can call that, so treat the numbers as a guide.';

create function public.count_step(p_step text, p_source text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.funnel_daily as f (step, source, total)
  values (p_step, p_source, 1)
  on conflict (day, step, source) do update set total = f.total + 1;
$$;

revoke all on function public.count_step(text, text) from public;
grant execute on function public.count_step(text, text) to anon, authenticated;

-- The weekly look: one row per week and source, with how many of each step made it to the next.
create view public.v_funnel_weekly with (security_invoker = true) as
select
  date_trunc('week', day)::date as week,
  source,
  coalesce(sum(total) filter (where step = 'visit'), 0)::bigint as visits,
  coalesce(sum(total) filter (where step = 'return'), 0)::bigint as came_back,
  coalesce(sum(total) filter (where step = 'lobby'), 0)::bigint as sat_down,
  coalesce(sum(total) filter (where step = 'start'), 0)::bigint as started,
  coalesce(sum(total) filter (where step = 'finish'), 0)::bigint as finished,
  coalesce(sum(total) filter (where step = 'rematch'), 0)::bigint as played_again,
  round(
    100.0 * sum(total) filter (where step = 'finish') / nullif(sum(total) filter (where step = 'visit'), 0)
  )::int as finished_per_100_visits
from public.funnel_daily
group by 1, 2;

revoke all on public.v_funnel_weekly from public, anon, authenticated;
grant select on public.v_funnel_weekly to service_role;
grant select on public.funnel_daily to service_role;
