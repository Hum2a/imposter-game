-- PRJ-2049: round results signed by the game room.
--
-- Before: players inserted their own results and could edit their own totals.
-- After: only `record_verified_round` can write a verified row, and it checks the
-- room's signature. Direct inserts still work for older clients, but stay unverified.
-- Existing rows are kept as unverified.
--
-- Setup after applying: store the same value the party worker has as
-- ROUND_RESULT_SECRET in Supabase Vault:
--   select vault.create_secret('<value>', 'round_result_secret');
-- Until then the function returns false and the app saves unverified rows.

create extension if not exists pgcrypto with schema extensions;

alter table public.player_rounds
  add column if not exists verified boolean not null default false;
alter table public.player_rounds
  add column if not exists receipt_id uuid;

create unique index if not exists player_rounds_receipt_idx
  on public.player_rounds (receipt_id);

comment on column public.player_rounds.verified is
  'True only when written by record_verified_round from a result the room signed.';

drop policy if exists "player_rounds_insert_own" on public.player_rounds;
create policy "player_rounds_insert_own"
  on public.player_rounds for insert
  with check (
    auth.uid() is not null
    and (auth.uid())::text = user_id
    and verified = false
    and receipt_id is null
  );

-- Totals are written by the trigger only (it is security definer).
drop policy if exists "player_stats_insert_own" on public.player_stats;
drop policy if exists "player_stats_update_own" on public.player_stats;

alter table public.player_stats
  add column if not exists verified_rounds int not null default 0;
alter table public.player_stats
  add column if not exists verified_wins int not null default 0;

create or replace function public.apply_verified_round_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.player_stats
  set verified_rounds = verified_rounds + 1,
      verified_wins = verified_wins
        + case when (new.winner = 'imposter') = new.was_imposter then 1 else 0 end
  where user_id = new.user_id;
  return new;
end;
$$;

-- Fires after player_rounds_stats_trigger (alphabetical order), which creates the row.
drop trigger if exists player_rounds_verified_stats_trigger on public.player_rounds;
create trigger player_rounds_verified_stats_trigger
  after insert on public.player_rounds
  for each row
  when (new.verified)
  execute procedure public.apply_verified_round_stats();

create or replace function public.record_verified_round(p_payload text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  r jsonb;
begin
  if auth.uid() is null then
    return false;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'round_result_secret'
  limit 1;
  if v_secret is null or length(v_secret) < 32 then
    return false;
  end if;

  if p_payload is null or p_signature is null
     or length(p_payload) > 8000
     or encode(
          extensions.hmac(convert_to(p_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
          'hex'
        ) <> p_signature then
    return false;
  end if;

  r := p_payload::jsonb;
  if r->>'user_id' is distinct from (auth.uid())::text then
    return false;
  end if;
  if (r->>'issued_at')::bigint not between
       extract(epoch from now())::bigint - 86400 and extract(epoch from now())::bigint + 300 then
    return false;
  end if;

  insert into public.player_rounds (
    user_id, round_index, winner, was_imposter, voted_for, party_room_id, reveal_reason,
    was_host, player_count, word_pack_id, clue_cycle, max_clue_rounds, write_seconds,
    vote_was_skip, imposter_player_id, imposter_display_name, voted_target_name,
    room_crew_wins, room_imposter_wins, room_rounds_completed, verified, receipt_id
  ) values (
    r->>'user_id', (r->>'round_index')::int, r->>'winner', (r->>'was_imposter')::boolean,
    r->>'voted_for', r->>'party_room_id', r->>'reveal_reason',
    (r->>'was_host')::boolean, (r->>'player_count')::int, r->>'word_pack_id',
    (r->>'clue_cycle')::int, (r->>'max_clue_rounds')::int, (r->>'write_seconds')::int,
    (r->>'vote_was_skip')::boolean, r->>'imposter_player_id', r->>'imposter_display_name',
    r->>'voted_target_name', (r->>'room_crew_wins')::int, (r->>'room_imposter_wins')::int,
    (r->>'room_rounds_completed')::int, true, (r->>'receipt_id')::uuid
  )
  on conflict (receipt_id) do nothing;
  return true;
end;
$$;

revoke all on function public.record_verified_round(text, text) from public;
grant execute on function public.record_verified_round(text, text) to authenticated;
