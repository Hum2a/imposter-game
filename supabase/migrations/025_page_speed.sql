-- How fast the game feels on real devices, and an alert when it gets slower (PRJ-2004).
-- Daily totals of "good", "fair" and "poor": no player, room, address or exact time.

create table if not exists public.speed_daily (
  day date not null default ((now() at time zone 'utc')::date),
  metric text not null check (metric in ('LCP', 'INP', 'CLS', 'SEAT')),
  screen text not null check (screen in ('landing', 'lobby', 'game', 'other')),
  device text not null check (device in ('computer', 'phone', 'weak')),
  place text not null check (place in ('web', 'discord')),
  grade text not null check (grade in ('good', 'fair', 'poor')),
  total bigint not null default 0,
  primary key (day, metric, screen, device, place, grade)
);

alter table public.speed_daily enable row level security;
revoke all on public.speed_daily from public, anon, authenticated;
comment on table public.speed_daily is
  'Anonymous daily totals. Written only by count_speed. Anybody can call that, so treat the numbers as a guide.';

-- One call for a whole visit: '{LCP:landing:good,CLS:lobby:poor}'. Anything else is left out.
create or replace function public.count_speed(p_device text, p_place text, p_seen text[])
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.speed_daily as s (metric, screen, device, place, grade, total)
  select distinct split_part(x, ':', 1), split_part(x, ':', 2), p_device, p_place, split_part(x, ':', 3), 1
  from unnest(p_seen[1:4]) as x
  where x ~ '^(LCP|INP|CLS|SEAT):(landing|lobby|game|other):(good|fair|poor)$'
  on conflict (day, metric, screen, device, place, grade) do update set total = s.total + 1;
$$;
revoke all on function public.count_speed(text, text, text[]) from public;
grant execute on function public.count_speed(text, text, text[]) to anon, authenticated;

-- The dashboard: one row per week for everything, then one per device and one per place.
-- The goal is 75% good, which is the same as "good for three visits in four".
create or replace view public.v_speed_weekly with (security_invoker = true) as
select
  date_trunc('week', s.day)::date as week, s.metric, s.screen, c.cut, c.value,
  sum(s.total)::bigint as visits,
  round(100.0 * coalesce(sum(s.total) filter (where s.grade = 'good'), 0) / sum(s.total))::int as good_pct,
  round(100.0 * coalesce(sum(s.total) filter (where s.grade = 'poor'), 0) / sum(s.total))::int as poor_pct
from public.speed_daily s
cross join lateral (values ('all', 'all'), ('device', s.device), ('place', s.place)) as c(cut, value)
group by 1, 2, 3, 4, 5;

-- The last 7 days against the 28 before: under the goal now, and at least 10 points worse.
-- Needs 50 visits on both sides, so a quiet week says nothing.
create or replace view public.v_speed_drops with (security_invoker = true) as
with sums as (
  select metric, screen, place,
    sum(total) filter (where day >= (now() at time zone 'utc')::date - 7) as now_total,
    sum(total) filter (where day >= (now() at time zone 'utc')::date - 7 and grade = 'good') as now_good,
    sum(total) filter (where day < (now() at time zone 'utc')::date - 7) as before_total,
    sum(total) filter (where day < (now() at time zone 'utc')::date - 7 and grade = 'good') as before_good
  from public.speed_daily
  where day >= (now() at time zone 'utc')::date - 35 and day < (now() at time zone 'utc')::date
  group by 1, 2, 3
), shares as (
  select metric, screen, place,
    round(100.0 * coalesce(before_good, 0) / before_total)::int as before_pct,
    round(100.0 * coalesce(now_good, 0) / now_total)::int as now_pct
  from sums where before_total >= 50 and now_total >= 50
)
select * from shares where now_pct < 75 and before_pct - now_pct >= 10;

revoke all on public.v_speed_weekly, public.v_speed_drops from public, anon, authenticated;
grant select on public.speed_daily, public.v_speed_weekly, public.v_speed_drops to service_role;

-- For the daily check in GitHub Actions: only what got slower where, never a number.
create or replace function public.speed_alerts()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select format('%s: %s got worse on the %s screen', place, metric, screen) from public.v_speed_drops order by 1;
$$;
revoke all on function public.speed_alerts() from public;
grant execute on function public.speed_alerts() to anon, authenticated;
