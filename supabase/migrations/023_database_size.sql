-- How much of the free plan's 500 MB is used, for the Usage workflow (docs/USAGE.md). One number, nothing about players.
create or replace function public.database_bytes()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select pg_catalog.pg_database_size(pg_catalog.current_database());
$$;
revoke all on function public.database_bytes() from public;
grant execute on function public.database_bytes() to anon, authenticated;
