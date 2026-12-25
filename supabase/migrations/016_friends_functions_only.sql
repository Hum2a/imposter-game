-- PRJ-1920: the friends tables could be read directly by whoever a row was about.
-- That told the sender of a friend request that it had been declined, and when.
-- The app only uses the friends functions, which leave that out, so close the tables.
revoke all on table
  public.friend_requests,
  public.friendships,
  public.blocks,
  public.lobby_invites,
  public.presence
from public, anon, authenticated;
