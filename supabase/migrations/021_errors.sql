-- What broke, grouped by release, and an alert when it breaks a lot (PRJ-1941).
-- The game server takes out names, words, room codes and addresses before anything gets here.

create table if not exists public.error_daily (
  day date not null default ((now() at time zone 'utc')::date),
  side text not null check (side in ('client', 'server')),
  area text not null check (area in ('screen', 'script', 'promise', 'discord', 'message', 'timer', 'request', 'room')),
  release text not null check (release ~ '^([0-9a-f]{7}|unknown)$'),
  text text not null check (length(text) <= 160),
  spot text not null check (length(spot) <= 70),
  total bigint not null default 0,
  primary key (day, side, area, release, text, spot)
);

alter table public.error_daily enable row level security;
revoke all on public.error_daily from public, anon, authenticated;
comment on table public.error_daily is
  'Scrubbed error counts, kept 90 days. Written only by record_error. Anybody can call that, so treat it as a guide.';

create or replace function public.record_error(p_side text, p_area text, p_release text, p_text text, p_spot text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day constant date := (now() at time zone 'utc')::date;
begin
  update public.error_daily set total = total + 1
  where day = v_day and side = p_side and area = p_area and release = p_release and text = p_text and spot = p_spot;
  if found then return; end if;
  delete from public.error_daily where day < v_day - 90;
  -- Made-up errors must not fill the disk.
  if (select count(*) from public.error_daily where day = v_day) >= 500 then return; end if;
  insert into public.error_daily as e (side, area, release, text, spot, total)
  values (p_side, p_area, p_release, p_text, p_spot, 1)
  on conflict (day, side, area, release, text, spot) do update set total = e.total + 1;
end;
$$;
revoke all on function public.record_error(text, text, text, text, text) from public;
grant execute on function public.record_error(text, text, text, text, text) to anon, authenticated;

-- One row per problem and release, newest and loudest first.
create or replace view public.v_errors with (security_invoker = true) as
select side, area, release, text, spot, sum(total)::bigint as total, min(day) as first_day, max(day) as last_day
from public.error_daily
group by side, area, release, text, spot
order by max(day) desc, sum(total) desc;

-- Today against the week before: three times the usual, and at least 5 on the server or 20 in browsers.
create or replace view public.v_error_spikes with (security_invoker = true) as
with days as (
  select side,
    coalesce(sum(total) filter (where day = (now() at time zone 'utc')::date), 0) as today,
    coalesce(sum(total) filter (where day < (now() at time zone 'utc')::date), 0) / 7.0 as usual
  from public.error_daily
  where day >= (now() at time zone 'utc')::date - 7
  group by side
)
select side, today::bigint, round(usual, 1) as usual from days
where today >= case side when 'server' then 5 else 20 end and today >= 3 * usual;

revoke all on public.v_errors, public.v_error_spikes from public, anon, authenticated;
grant select on public.error_daily, public.v_errors, public.v_error_spikes to service_role;

-- For GitHub Actions: only which side, never a message or a number.
create or replace function public.error_alerts()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select case side when 'server' then 'The game server is failing much more than usual' else 'Browsers are hitting many more errors than usual' end
  from public.v_error_spikes order by side desc;
$$;
revoke all on function public.error_alerts() from public;
grant execute on function public.error_alerts() to anon, authenticated;
