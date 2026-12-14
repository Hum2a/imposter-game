-- Friends MVP (MUD-279): request/accept friendships, blocks, lobby invites,
-- simple presence. Spec: docs/FRIENDS_ROADMAP.md + decided defaults.
--
-- IMPORTANT: this file is code only. It has NOT been applied to any Supabase
-- project by the agent. Apply deliberately (Supabase CLI `supabase db push`
-- or paste into the SQL editor) after review.
--
-- Privacy model:
-- * No public friend lists: RLS lets a user read only rows they are party to
--   (blocks: only the blocker can read them; the blocked person is not told).
-- * All writes go through SECURITY DEFINER functions that check auth.uid(),
--   reject anonymous sessions, enforce blocks and rate limits. There are no
--   direct INSERT/UPDATE/DELETE policies for clients.
-- * Friends see display name, public-lobby avatar, online/offline and a
--   joinable current lobby only. No last-seen, email, Discord id, stats or
--   history is returned by any function here.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables (ids are Supabase auth user ids as text, like web_profiles.id)
-- ---------------------------------------------------------------------------

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user text not null,
  to_user text not null,
  status text not null default 'pending' check (status in ('pending', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
-- One live pending request per ordered pair; declined rows are kept for the
-- 7-day re-request cooldown and the rolling rate-limit count.
create unique index if not exists friend_requests_one_pending
  on public.friend_requests (from_user, to_user) where status = 'pending';
create index if not exists friend_requests_from_created
  on public.friend_requests (from_user, created_at desc);
create index if not exists friend_requests_to_status
  on public.friend_requests (to_user, status);

create table if not exists public.friendships (
  user_a text not null,
  user_b text not null,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table if not exists public.blocks (
  blocker text not null,
  blocked text not null,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);

create table if not exists public.lobby_invites (
  id uuid primary key default gen_random_uuid(),
  from_user text not null,
  to_user text not null,
  lobby_code text not null check (char_length(lobby_code) between 1 and 32),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  check (from_user <> to_user)
);
create index if not exists lobby_invites_to_expires
  on public.lobby_invites (to_user, expires_at desc);
create index if not exists lobby_invites_from_created
  on public.lobby_invites (from_user, created_at desc);

-- Heartbeat presence. last_seen_at never leaves the server: list_friends()
-- converts it to an online boolean (active within 5 minutes).
create table if not exists public.presence (
  user_id text primary key,
  avatar text not null default '',
  current_lobby_code text,
  lobby_joinable boolean not null default false,
  last_seen_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row-level security: read-own-party only, no direct client writes
-- ---------------------------------------------------------------------------

alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.lobby_invites enable row level security;
alter table public.presence enable row level security;

create policy "friend_requests_select_party"
  on public.friend_requests for select
  using (auth.uid() is not null and (auth.uid())::text in (from_user, to_user));

create policy "friendships_select_party"
  on public.friendships for select
  using (auth.uid() is not null and (auth.uid())::text in (user_a, user_b));

-- Only the blocker may read blocks (the blocked person is never told).
create policy "blocks_select_blocker"
  on public.blocks for select
  using (auth.uid() is not null and (auth.uid())::text = blocker);

create policy "lobby_invites_select_party"
  on public.lobby_invites for select
  using (auth.uid() is not null and (auth.uid())::text in (from_user, to_user));

create policy "presence_select_own"
  on public.presence for select
  using (auth.uid() is not null and (auth.uid())::text = user_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Friends require a signed-in, non-anonymous account.
create or replace function public.friends_require_account()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := (auth.uid())::text;
begin
  if me is null then
    raise exception 'FRIENDS_SIGN_IN_REQUIRED';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'FRIENDS_SIGN_IN_REQUIRED';
  end if;
  return me;
end;
$$;

create or replace function public.friends_are_friends(a text, b text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where user_a = least(a, b) and user_b = greatest(a, b)
  );
$$;

create or replace function public.friends_is_blocked_either_way(a text, b text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker = a and blocked = b) or (blocker = b and blocked = a)
  );
$$;

-- ---------------------------------------------------------------------------
-- Friend requests / friendships
-- ---------------------------------------------------------------------------

-- Returns 'pending', or 'accepted' when the other person already had a
-- pending request to you (mutual intent = friendship).
create or replace function public.send_friend_request(target_user text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
  recent_count integer;
  last_decline timestamptz;
begin
  if target_user is null or target_user = me then
    raise exception 'FRIENDS_INVALID_TARGET';
  end if;
  if not exists (select 1 from public.web_profiles where id = target_user) then
    raise exception 'FRIENDS_USER_NOT_FOUND';
  end if;
  if public.friends_is_blocked_either_way(me, target_user) then
    -- Deliberately generic: never reveal a block.
    raise exception 'FRIENDS_UNAVAILABLE';
  end if;
  if public.friends_are_friends(me, target_user) then
    return 'accepted';
  end if;

  -- Mutual pending request counts as accepting theirs.
  if exists (
    select 1 from public.friend_requests
    where from_user = target_user and to_user = me and status = 'pending'
  ) then
    delete from public.friend_requests
    where status = 'pending'
      and ((from_user = me and to_user = target_user)
        or (from_user = target_user and to_user = me));
    insert into public.friendships (user_a, user_b)
    values (least(me, target_user), greatest(me, target_user))
    on conflict do nothing;
    return 'accepted';
  end if;

  -- After a decline, wait 7 days before requesting the same person again.
  select max(responded_at) into last_decline
  from public.friend_requests
  where from_user = me and to_user = target_user and status = 'declined';
  if last_decline is not null and last_decline > now() - interval '7 days' then
    raise exception 'FRIENDS_DECLINE_COOLDOWN';
  end if;

  -- At most 20 requests sent per rolling 24 hours.
  select count(*) into recent_count
  from public.friend_requests
  where from_user = me and created_at > now() - interval '24 hours';
  if recent_count >= 20 then
    raise exception 'FRIENDS_RATE_LIMITED';
  end if;

  insert into public.friend_requests (from_user, to_user)
  values (me, target_user)
  on conflict (from_user, to_user) where status = 'pending' do nothing;
  return 'pending';
end;
$$;

create or replace function public.respond_friend_request(from_user_id text, accept boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
  req public.friend_requests%rowtype;
begin
  select * into req from public.friend_requests
  where from_user = from_user_id and to_user = me and status = 'pending';
  if not found then
    raise exception 'FRIENDS_REQUEST_NOT_FOUND';
  end if;
  if accept then
    if public.friends_is_blocked_either_way(me, from_user_id) then
      raise exception 'FRIENDS_UNAVAILABLE';
    end if;
    delete from public.friend_requests where id = req.id;
    insert into public.friendships (user_a, user_b)
    values (least(me, from_user_id), greatest(me, from_user_id))
    on conflict do nothing;
    return 'accepted';
  end if;
  -- Declining keeps a row for the cooldown; the sender is not told why.
  update public.friend_requests
  set status = 'declined', responded_at = now()
  where id = req.id;
  return 'declined';
end;
$$;

create or replace function public.remove_friend(other_user text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  delete from public.friendships
  where user_a = least(me, other_user) and user_b = greatest(me, other_user);
end;
$$;

-- Blocking removes any friendship/pending requests both ways and stops
-- requests, invites and presence in both directions. Not notified.
create or replace function public.block_user(other_user text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  if other_user is null or other_user = me then
    raise exception 'FRIENDS_INVALID_TARGET';
  end if;
  insert into public.blocks (blocker, blocked) values (me, other_user)
  on conflict do nothing;
  delete from public.friendships
  where user_a = least(me, other_user) and user_b = greatest(me, other_user);
  delete from public.friend_requests
  where status = 'pending'
    and ((from_user = me and to_user = other_user)
      or (from_user = other_user and to_user = me));
  delete from public.lobby_invites
  where (from_user = me and to_user = other_user)
     or (from_user = other_user and to_user = me);
end;
$$;

-- Unblocking does not restore the friendship.
create or replace function public.unblock_user(other_user text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  delete from public.blocks where blocker = me and blocked = other_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lobby invites (friends only, 10 per 10 minutes, expire after 30 minutes;
-- the client also treats an invite as dead once its lobby has closed)
-- ---------------------------------------------------------------------------

create or replace function public.send_lobby_invite(target_user text, code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
  recent_count integer;
  invite_id uuid;
begin
  if code is null or char_length(trim(code)) = 0 then
    raise exception 'FRIENDS_INVALID_TARGET';
  end if;
  if not public.friends_are_friends(me, target_user) then
    raise exception 'FRIENDS_NOT_FRIENDS';
  end if;
  if public.friends_is_blocked_either_way(me, target_user) then
    raise exception 'FRIENDS_UNAVAILABLE';
  end if;
  select count(*) into recent_count
  from public.lobby_invites
  where from_user = me and created_at > now() - interval '10 minutes';
  if recent_count >= 10 then
    raise exception 'FRIENDS_RATE_LIMITED';
  end if;
  insert into public.lobby_invites (from_user, to_user, lobby_code)
  values (me, target_user, trim(code))
  returning id into invite_id;
  return invite_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Presence heartbeat (online = seen within 5 minutes; never exposed raw)
-- ---------------------------------------------------------------------------

create or replace function public.heartbeat_presence(
  avatar_token text,
  lobby_code text,
  joinable boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  insert into public.presence (user_id, avatar, current_lobby_code, lobby_joinable, last_seen_at)
  values (me, coalesce(avatar_token, ''), lobby_code, coalesce(joinable, false), now())
  on conflict (user_id) do update
    set avatar = excluded.avatar,
        current_lobby_code = excluded.current_lobby_code,
        lobby_joinable = excluded.lobby_joinable,
        last_seen_at = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- Reads (safe columns only)
-- ---------------------------------------------------------------------------

-- Exact display-name lookup (no global search): returns every exact
-- case-insensitive match except yourself and anyone blocked either way.
create or replace function public.find_friend_candidate(exact_display_name text)
returns table (user_id text, display_name text, avatar text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  return query
  select p.id, p.display_name, coalesce(pr.avatar, '')
  from public.web_profiles p
  left join public.presence pr on pr.user_id = p.id
  where lower(p.display_name) = lower(trim(exact_display_name))
    and p.id <> me
    and not public.friends_is_blocked_either_way(me, p.id)
  limit 10;
end;
$$;

create or replace function public.list_friends()
returns table (
  user_id text,
  display_name text,
  avatar text,
  online boolean,
  current_lobby_code text
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  return query
  select
    other.id,
    coalesce(p.display_name, 'Player'),
    coalesce(pr.avatar, ''),
    coalesce(pr.last_seen_at > now() - interval '5 minutes', false),
    case
      when pr.lobby_joinable
        and pr.last_seen_at > now() - interval '5 minutes'
        and not public.friends_is_blocked_either_way(me, other.id)
      then pr.current_lobby_code
      else null
    end
  from (
    select user_b as id from public.friendships where user_a = me
    union
    select user_a as id from public.friendships where user_b = me
  ) other
  left join public.web_profiles p on p.id = other.id
  left join public.presence pr on pr.user_id = other.id
  where not public.friends_is_blocked_either_way(me, other.id);
end;
$$;

create or replace function public.list_friend_requests()
returns table (
  from_user text,
  to_user text,
  direction text,
  display_name text,
  avatar text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  return query
  select
    r.from_user,
    r.to_user,
    case when r.to_user = me then 'incoming' else 'outgoing' end,
    coalesce(p.display_name, 'Player'),
    coalesce(pr.avatar, ''),
    r.created_at
  from public.friend_requests r
  left join public.web_profiles p
    on p.id = case when r.to_user = me then r.from_user else r.to_user end
  left join public.presence pr
    on pr.user_id = case when r.to_user = me then r.from_user else r.to_user end
  where r.status = 'pending' and me in (r.from_user, r.to_user)
    and not public.friends_is_blocked_either_way(
      me, case when r.to_user = me then r.from_user else r.to_user end);
end;
$$;

create or replace function public.list_blocks()
returns table (user_id text, display_name text, avatar text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  return query
  select b.blocked, coalesce(p.display_name, 'Player'), coalesce(pr.avatar, '')
  from public.blocks b
  left join public.web_profiles p on p.id = b.blocked
  left join public.presence pr on pr.user_id = b.blocked
  where b.blocker = me;
end;
$$;

create or replace function public.list_lobby_invites()
returns table (
  id uuid,
  from_user text,
  display_name text,
  lobby_code text,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me text := public.friends_require_account();
begin
  return query
  select i.id, i.from_user, coalesce(p.display_name, 'Player'), i.lobby_code, i.expires_at
  from public.lobby_invites i
  left join public.web_profiles p on p.id = i.from_user
  where i.to_user = me
    and i.expires_at > now()
    and public.friends_are_friends(me, i.from_user)
    and not public.friends_is_blocked_either_way(me, i.from_user)
  order by i.created_at desc;
end;
$$;

-- Functions check the account themselves; still, only signed-in roles may call.
revoke execute on function public.friends_require_account() from public, anon;
revoke execute on function public.send_friend_request(text) from public, anon;
revoke execute on function public.respond_friend_request(text, boolean) from public, anon;
revoke execute on function public.remove_friend(text) from public, anon;
revoke execute on function public.block_user(text) from public, anon;
revoke execute on function public.unblock_user(text) from public, anon;
revoke execute on function public.send_lobby_invite(text, text) from public, anon;
revoke execute on function public.heartbeat_presence(text, text, boolean) from public, anon;
revoke execute on function public.find_friend_candidate(text) from public, anon;
revoke execute on function public.list_friends() from public, anon;
revoke execute on function public.list_friend_requests() from public, anon;
revoke execute on function public.list_blocks() from public, anon;
revoke execute on function public.list_lobby_invites() from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_friend_request(text, boolean) to authenticated;
grant execute on function public.remove_friend(text) to authenticated;
grant execute on function public.block_user(text) to authenticated;
grant execute on function public.unblock_user(text) to authenticated;
grant execute on function public.send_lobby_invite(text, text) to authenticated;
grant execute on function public.heartbeat_presence(text, text, boolean) to authenticated;
grant execute on function public.find_friend_candidate(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.list_friend_requests() to authenticated;
grant execute on function public.list_blocks() to authenticated;
grant execute on function public.list_lobby_invites() to authenticated;
