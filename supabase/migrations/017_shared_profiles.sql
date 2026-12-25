-- PRJ-1921 and PRJ-1922: a player can share their record at /player/<share id>.
-- Private until they turn it on. The link holds a random id, not their account id, and turning
-- sharing off deletes it, so an old link stops working for good.

create table if not exists public.shared_profiles (
  user_id text primary key,
  share_id uuid not null unique default gen_random_uuid(),
  avatar text not null default '' check (char_length(avatar) <= 200),
  created_at timestamptz not null default now()
);

alter table public.shared_profiles enable row level security;
-- Only the functions below may touch it.
revoke all on table public.shared_profiles from public, anon, authenticated;

-- The caller's link, or null while they are private. Keeps the picture fresh, and never starts sharing.
create or replace function public.my_shared_profile(p_avatar text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  update public.shared_profiles
  set avatar = left(coalesce(p_avatar, ''), 200)
  where user_id = (auth.uid())::text
  returning share_id;
$$;

create or replace function public.set_profile_shared(p_on boolean, p_avatar text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := public.friends_require_account();
  v_share uuid;
begin
  if p_on is not true then
    delete from public.shared_profiles where user_id = me;
    return null;
  end if;
  insert into public.shared_profiles (user_id, avatar)
  values (me, left(coalesce(p_avatar, ''), 200))
  on conflict (user_id) do update set avatar = excluded.avatar
  returning share_id into v_share;
  return v_share;
end;
$$;

-- Name, picture and one small fact per round. No other player, room, time or account id is in it.
-- The facts match factFromRow in src/lib/player-record.ts.
create or replace function public.get_shared_profile(p_share uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', coalesce(p.display_name, 'Player'),
    'avatar', s.avatar,
    'rounds', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'w', r.winner <> 'none' and (r.winner = 'imposter') = r.was_imposter,
          'i', r.was_imposter,
          'v', case
            when r.vote_was_skip then 'skip'
            when coalesce(r.voted_for, '') = '' then 'none'
            when r.voted_for = r.imposter_player_id
              or r.voted_target_name = any (string_to_array(r.imposter_display_name, ' & ')) then 'right'
            else 'wrong'
          end,
          'n', coalesce(r.player_count, 0),
          'r', r.reveal_reason,
          'h', coalesce(r.was_host, false),
          'k', r.word_pack_id
        )
        order by r.created_at
      )
      from (
        select * from public.player_rounds
        where user_id = s.user_id
        order by created_at desc
        limit 1000
      ) r
    ), '[]'::jsonb)
  )
  from public.shared_profiles s
  left join public.web_profiles p on p.id = s.user_id
  where s.share_id = p_share;
$$;

revoke all on function public.my_shared_profile(text) from public, anon;
revoke all on function public.set_profile_shared(boolean, text) from public, anon;
revoke all on function public.get_shared_profile(uuid) from public;
grant execute on function public.my_shared_profile(text) to authenticated;
grant execute on function public.set_profile_shared(boolean, text) to authenticated;
grant execute on function public.get_shared_profile(uuid) to anon, authenticated;
