-- PRJ-1973: everybody can take their data with them or have it deleted, and old data goes by itself.
-- What is kept, why and for how long: docs/DATA.md.

-- Everything we keep about the caller.
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_id text := me::text;
begin
  if me is null then
    raise exception 'DATA_SIGN_IN_REQUIRED';
  end if;
  return jsonb_build_object(
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u where u.id = me),
    'profile', (select to_jsonb(t) from public.web_profiles t where t.id = my_id),
    'rounds', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.player_rounds t where t.user_id = my_id),
    'totals', (select to_jsonb(t) from public.player_stats t where t.user_id = my_id),
    'daily_puzzles', (select coalesce(jsonb_agg(to_jsonb(t) order by t.puzzle_date), '[]') from public.daily_results t where t.user_id = me),
    'word_lists', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.saved_word_lists t where t.user_id = my_id),
    'shared_packs', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.shared_word_packs t where t.owner = me),
    'pack_reports', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.shared_pack_reports t where t.reporter = me),
    'shared_record', (select to_jsonb(t) from public.shared_profiles t where t.user_id = my_id),
    'usage', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]') from public.player_usage_events t where t.user_id = my_id),
    'presence', (select to_jsonb(t) from public.presence t where t.user_id = my_id),
    'friends', (select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'since', f.created_at) order by f.created_at), '[]')
                from public.friendships f left join public.web_profiles p on p.id = case when f.user_a = my_id then f.user_b else f.user_a end
                where my_id in (f.user_a, f.user_b)),
    -- An answered "no" stays between the two: the one who asked is not told.
    'friend_requests', (select coalesce(jsonb_agg(jsonb_build_object('sent', r.from_user = my_id, 'name', p.display_name, 'at', r.created_at) order by r.created_at), '[]')
                from public.friend_requests r left join public.web_profiles p on p.id = case when r.from_user = my_id then r.to_user else r.from_user end
                where my_id in (r.from_user, r.to_user)),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('name', p.display_name, 'since', b.created_at) order by b.created_at), '[]')
                from public.blocks b left join public.web_profiles p on p.id = b.blocked where b.blocker = my_id),
    'invites', (select coalesce(jsonb_agg(jsonb_build_object('sent', i.from_user = my_id, 'table', i.lobby_code, 'at', i.created_at) order by i.created_at), '[]')
                from public.lobby_invites i where my_id in (i.from_user, i.to_user))
  );
end;
$$;

-- Removes every trace of one person. Only the two functions below may call it.
create or replace function public.forget_player(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  gone text := p_id::text;
begin
  delete from public.player_rounds where user_id = gone;
  delete from public.player_stats where user_id = gone;
  delete from public.saved_word_lists where user_id = gone;
  delete from public.player_usage_events where user_id = gone;
  delete from public.shared_profiles where user_id = gone;
  delete from public.presence where user_id = gone;
  delete from public.friendships where gone in (user_a, user_b);
  delete from public.friend_requests where gone in (from_user, to_user);
  delete from public.blocks where gone in (blocker, blocked);
  delete from public.lobby_invites where gone in (from_user, to_user);
  delete from public.daily_results where user_id = p_id;
  delete from public.shared_word_packs where owner = p_id;
  -- A report still counts, without saying whose it was.
  delete from public.shared_pack_reports where reporter = p_id;
  -- Rounds of the others: "somebody", and their own result stays right.
  update public.player_rounds set voted_target_name = null, voted_for = 'deleted' where voted_for = gone;
  update public.player_rounds set imposter_display_name = null, imposter_player_id = 'deleted' where imposter_player_id = gone;
  delete from public.web_profiles where id = gone;
  delete from auth.users where id = p_id;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'DATA_SIGN_IN_REQUIRED';
  end if;
  perform public.forget_player(auth.uid());
end;
$$;

-- Every night: what is past its time in docs/DATA.md goes.
create or replace function public.tidy_up()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old uuid;
begin
  delete from public.player_usage_events where created_at < now() - interval '90 days';
  delete from public.error_daily where day < (now() at time zone 'utc')::date - 90;
  delete from public.presence where last_seen_at < now() - interval '30 days';
  delete from public.lobby_invites where expires_at < now() - interval '1 day';
  delete from public.friend_requests where created_at < now() - interval '90 days';
  delete from public.pair_feedback_receipts where created_at < now() - interval '3 days';
  delete from public.shared_pack_reports where created_at < now() - interval '1 year';
  -- Online guests have no way back in once their browser forgets them.
  for old in
    select u.id from auth.users u
    where u.is_anonymous
      and greatest(
        u.created_at,
        u.last_sign_in_at,
        (select max(s.updated_at) from auth.sessions s where s.user_id = u.id),
        (select max(r.created_at) from public.player_rounds r where r.user_id = u.id::text)
      ) < now() - interval '1 year'
    limit 500
  loop
    perform public.forget_player(old);
  end loop;
end;
$$;

-- Says so when the nightly tidying has stopped (.github/workflows/alerts.yml).
create or replace function public.tidy_alerts()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select 'Old data is not being deleted any more'
  where exists (select 1 from public.player_usage_events where created_at < now() - interval '93 days')
     or exists (select 1 from public.presence where last_seen_at < now() - interval '33 days')
     or exists (select 1 from public.lobby_invites where expires_at < now() - interval '4 days');
$$;

revoke all on function public.export_my_data() from public, anon;
revoke all on function public.delete_my_account() from public, anon;
revoke all on function public.forget_player(uuid) from public, anon, authenticated;
revoke all on function public.tidy_up() from public, anon, authenticated;
grant execute on function public.export_my_data() to authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.tidy_alerts() to anon, authenticated;

-- Only signed-in players have rounds to save.
revoke all on function public.record_verified_round(text, text) from public, anon;
grant execute on function public.record_verified_round(text, text) to authenticated;

-- These run by themselves or inside others. Nobody has to be able to call them.
revoke all on function public.friends_require_account() from public, anon, authenticated;
revoke all on function public.apply_player_round_stats() from public, anon, authenticated;
revoke all on function public.apply_verified_round_stats() from public, anon, authenticated;
revoke all on function public.feature_flags_stamp() from public, anon, authenticated;

-- Test databases have no clock.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tidy-up', '17 3 * * *', 'select public.tidy_up()');
  end if;
end;
$$;
