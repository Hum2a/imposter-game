-- PRJ-1868: Daily Imposter results for signed-in players (streaks across devices).
-- Not applied by the agent. Until it is, streaks are kept in the browser only.

create table if not exists public.daily_results (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  puzzle_date date not null,
  score smallint not null check (score between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (user_id, puzzle_date)
);

alter table public.daily_results enable row level security;

drop policy if exists "daily_results_select_own" on public.daily_results;
create policy "daily_results_select_own"
  on public.daily_results for select
  using (auth.uid() = user_id);

-- Only today's puzzle (it resets at 00:00 UTC), with an hour's grace for one
-- finished just after midnight. No update or delete: a day is played once.
drop policy if exists "daily_results_insert_own" on public.daily_results;
create policy "daily_results_insert_own"
  on public.daily_results for insert
  with check (
    auth.uid() = user_id
    and puzzle_date between ((now() at time zone 'utc') - interval '1 hour')::date
                        and (now() at time zone 'utc')::date
  );
