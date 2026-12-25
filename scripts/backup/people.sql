-- Made-up people for the restore drill.
insert into auth.users (id, email, encrypted_password, aud, role) values
  ('00000000-0000-4000-8000-00000000000a', 'ada@example.test', 'x', 'authenticated', 'authenticated'),
  ('00000000-0000-4000-8000-00000000000b', 'bob@example.test', 'y', 'authenticated', 'authenticated');
insert into web_profiles (id, display_name) values
  ('00000000-0000-4000-8000-00000000000a', 'Ada "the quiet" O''Neill; 🍅'), ('00000000-0000-4000-8000-00000000000b', 'Bob');
insert into player_usage_events (user_id, event_type)
  select '00000000-0000-4000-8000-00000000000a', 'round_recorded' from generate_series(1, 20000);
select record_error('server', 'message', 'abc1234', 'TypeError: <text>', 'index.js:1:2');
update feature_flags set is_off = true, why = 'drill' where name = 'replays';
