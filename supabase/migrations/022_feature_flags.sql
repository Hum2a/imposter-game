-- Switches that turn a part of the game off without a deploy (PRJ-1955). What each does: docs/FLAGS.md.

create table if not exists public.feature_flags (
  name text primary key,
  is_off boolean not null default false,
  why text check (length(why) <= 200),
  changed_at timestamptz not null default now()
);
insert into public.feature_flags (name) values
  ('effects'), ('public_tables'), ('friends'), ('analytics'), ('replays'), ('special_modes')
on conflict (name) do nothing;

alter table public.feature_flags enable row level security;
revoke all on public.feature_flags from public, anon, authenticated;
grant select, update on public.feature_flags to service_role;
comment on table public.feature_flags is 'Set is_off to true to switch something off. The game notices within about two minutes.';

create or replace function public.feature_flags_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_off is distinct from old.is_off then new.changed_at = now(); end if;
  return new;
end;
$$;
revoke all on function public.feature_flags_stamp() from public, anon, authenticated;
drop trigger if exists feature_flags_stamp on public.feature_flags;
create trigger feature_flags_stamp before update on public.feature_flags
  for each row execute function public.feature_flags_stamp();

-- For the game server. Only names, never the reason.
create or replace function public.flags_off()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(name order by name), '{}') from public.feature_flags where is_off;
$$;
revoke all on function public.flags_off() from public;
grant execute on function public.flags_off() to anon, authenticated;

-- For GitHub Actions: something switched off for two weeks is either broken for good or forgotten.
create or replace function public.flag_alerts()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select format('"%s" has been switched off for more than two weeks', name)
  from public.feature_flags where is_off and changed_at < now() - interval '14 days' order by name;
$$;
revoke all on function public.flag_alerts() from public;
grant execute on function public.flag_alerts() to anon, authenticated;
