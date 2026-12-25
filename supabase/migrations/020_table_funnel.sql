-- How far tables get, by web or Discord, table size and word pack (PRJ-1940).
-- Daily totals sent by the game server: no player, room, name, word or address.

create table if not exists public.table_funnel_daily (
  day date not null default ((now() at time zone 'utc')::date),
  step text not null check (step in ('seated', 'start', 'clues', 'vote', 'finish', 'rematch')),
  place text not null check (place in ('web', 'discord')),
  size text not null check (size in ('any', '3-4', '5-6', '7-9', '10+')),
  pack text not null check (pack ~ '^[a-z0-9-]{1,40}$'),
  total bigint not null default 0,
  primary key (day, step, place, size, pack)
);

alter table public.table_funnel_daily enable row level security;
revoke all on public.table_funnel_daily from public, anon, authenticated;
comment on table public.table_funnel_daily is
  'Anonymous daily totals. Written only by count_table_step. Anybody can call that, so treat the numbers as a guide.';

create or replace function public.count_table_step(p_step text, p_place text, p_size text, p_pack text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day constant date := (now() at time zone 'utc')::date;
begin
  update public.table_funnel_daily set total = total + 1
  where day = v_day and step = p_step and place = p_place and size = p_size and pack = p_pack;
  if found then return; end if;
  -- Made-up pack names must not fill the disk.
  if (select count(*) from public.table_funnel_daily where day = v_day) >= 1000 then return; end if;
  insert into public.table_funnel_daily as f (step, place, size, pack, total)
  values (p_step, p_place, p_size, p_pack, 1)
  on conflict (day, step, place, size, pack) do update set total = f.total + 1;
end;
$$;
revoke all on function public.count_table_step(text, text, text, text) from public;
grant execute on function public.count_table_step(text, text, text, text) to anon, authenticated;

-- The dashboard: one row per week for everything, then one per place, size and pack.
-- "seated" has no size or pack yet, so those rows begin at "start".
create or replace view public.v_table_funnel_weekly with (security_invoker = true) as
with cuts as (
  select f.day, f.step, f.total, c.cut, c.value
  from public.table_funnel_daily f
  cross join lateral (values ('all', 'all'), ('place', f.place), ('size', f.size), ('pack', f.pack)) as c(cut, value)
  where c.value <> 'any'
), sums as (
  select
    date_trunc('week', day)::date as week, cut, value,
    coalesce(sum(total) filter (where step = 'seated'), 0)::bigint as seated,
    coalesce(sum(total) filter (where step = 'start'), 0)::bigint as started,
    coalesce(sum(total) filter (where step = 'clues'), 0)::bigint as gave_clues,
    coalesce(sum(total) filter (where step = 'vote'), 0)::bigint as voted,
    coalesce(sum(total) filter (where step = 'finish'), 0)::bigint as finished,
    coalesce(sum(total) filter (where step = 'rematch'), 0)::bigint as played_again
  from cuts group by 1, 2, 3
)
select *,
  round(100.0 * started / nullif(seated, 0))::int as start_pct,
  round(100.0 * gave_clues / nullif(started, 0))::int as clues_pct,
  round(100.0 * voted / nullif(gave_clues, 0))::int as vote_pct,
  round(100.0 * finished / nullif(voted, 0))::int as finish_pct,
  round(100.0 * played_again / nullif(finished, 0))::int as rematch_pct
from sums;

-- A step that lost 15 points or more in the last 7 days, against the 28 days before, on web or Discord.
-- Needs 30 tables on both sides, so a quiet week says nothing.
create or replace view public.v_table_drops with (security_invoker = true) as
with totals as (
  select place, step,
    coalesce(sum(total) filter (where day >= (now() at time zone 'utc')::date - 7), 0) as now_total,
    coalesce(sum(total) filter (where day < (now() at time zone 'utc')::date - 7), 0) as before_total
  from public.table_funnel_daily
  where day >= (now() at time zone 'utc')::date - 35 and day < (now() at time zone 'utc')::date
  group by 1, 2
), pairs(earlier, later) as (
  values ('seated', 'start'), ('start', 'clues'), ('clues', 'vote'), ('vote', 'finish'), ('finish', 'rematch')
)
select e.place, p.earlier, p.later,
  round(100.0 * coalesce(l.before_total, 0) / e.before_total)::int as before_pct,
  round(100.0 * coalesce(l.now_total, 0) / e.now_total)::int as now_pct
from pairs p
join totals e on e.step = p.earlier
left join totals l on l.step = p.later and l.place = e.place
where e.before_total >= 30 and e.now_total >= 30
  and 100.0 * coalesce(l.before_total, 0) / e.before_total - 100.0 * coalesce(l.now_total, 0) / e.now_total >= 15;

-- The Monday note, one line at a time.
create or replace view public.v_weekly_note with (security_invoker = true) as
with last_week as (
  select * from public.v_table_funnel_weekly
  where week = date_trunc('week', now() at time zone 'utc')::date - 7
)
select 1 as line, coalesce(
  (select format('%s tables filled up, %s started, %s finished a round, %s played again.', seated, started, finished, played_again)
   from last_week where cut = 'all'),
  'Nobody filled a table last week.') as note
union all
select 2, format('%s: %s%% of full tables start, %s%% of those finish, %s%% play again.', value,
  coalesce(start_pct, 0), coalesce(round(100.0 * finished / nullif(started, 0))::int, 0), coalesce(rematch_pct, 0))
from last_week where cut = 'place'
union all
(select 3, format('Table size %s finishes %s%% of the time (%s tables).', value, round(100.0 * finished / started)::int, started)
 from last_week where cut = 'size' and started > 0 order by value)
union all
(select 4, format('Pack "%s": %s tables, %s%% played again.', value, started, coalesce(rematch_pct, 0))
 from last_week where cut = 'pack' and started > 0 order by started desc limit 5)
union all
select 5, format('LOOK AT THIS: on %s, "%s" to "%s" fell from %s%% to %s%%.', place, earlier, later, before_pct, now_pct)
from public.v_table_drops
order by line;

revoke all on public.v_table_funnel_weekly, public.v_table_drops, public.v_weekly_note from public, anon, authenticated;
grant select on public.table_funnel_daily, public.v_table_funnel_weekly, public.v_table_drops, public.v_weekly_note to service_role;

-- For the daily check in GitHub Actions: only which step fell where, never a number.
create or replace function public.funnel_alerts()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select format('%s: fewer tables get from %s to %s', place, earlier, later) from public.v_table_drops order by 1;
$$;
revoke all on function public.funnel_alerts() from public;
grant execute on function public.funnel_alerts() to anon, authenticated;
