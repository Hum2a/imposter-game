-- PRJ-2049 follow-up: close two gaps left by 009 and 010.
--
-- 009: the usage views ran with their owner's rights, so they skipped row level
-- security and anyone could read every player's daily counts. Now they follow the
-- rules of whoever is asking.
alter view public.v_player_usage_events_daily set (security_invoker = true);
alter view public.v_player_usage_round_recorded_daily set (security_invoker = true);
revoke all on public.v_player_usage_events_daily from public, anon;
revoke all on public.v_player_usage_round_recorded_daily from public, anon;

-- 010: these two helpers take any pair of ids, so a caller could find out who is
-- friends with, or has blocked, whom. The friends functions run as their owner and
-- can still use them.
revoke all on function public.friends_are_friends(text, text) from public, anon, authenticated;
revoke all on function public.friends_is_blocked_either_way(text, text) from public, anon, authenticated;
