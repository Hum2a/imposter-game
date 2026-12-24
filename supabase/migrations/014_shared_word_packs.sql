-- PRJ-1885: word packs people share with a short code.
-- Not applied by the agent. Until it is, sharing says it is not available.
--
-- The tables are closed. Everything goes through four functions:
--   share_word_pack    signed-in players; checks size, length and rude words
--   get_shared_pack    anyone with the code, guests included
--   report_shared_pack anyone; three different signed-in players hide a pack
--   remove_shared_pack the owner
-- To review: open v_reported_packs. Set hidden = true to take a pack down, or
-- hidden = false and reviewed = true to keep it up whatever is reported later.

create table if not exists public.shared_word_packs (
  code text primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  name text not null,
  pairs jsonb not null,
  hidden boolean not null default false,
  reviewed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists shared_word_packs_owner_idx on public.shared_word_packs (owner);

create table if not exists public.shared_pack_reports (
  code text not null references public.shared_word_packs (code) on delete cascade,
  -- Null for guests. They are noted, but do not count towards hiding a pack.
  reporter uuid,
  created_at timestamptz not null default now()
);
create unique index if not exists shared_pack_reports_once_idx
  on public.shared_pack_reports (code, reporter);

alter table public.shared_word_packs enable row level security;
alter table public.shared_pack_reports enable row level security;
revoke all on public.shared_word_packs, public.shared_pack_reports from public, anon, authenticated;

-- Same words as server/src/word-profanity.ts (a test compares them).
create or replace function public.has_rude_word(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(p_text) ~ '(^|[^a-z0-9''])''*(fuck|shit|bitch|asshole|bastard|dick|cock|piss|cunt|slut|whore|retard)''*([^a-z0-9'']|$)';
$$;

create or replace function public.share_word_pack(p_name text, p_pairs jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_alphabet constant text := 'BCDFGHJKLMNPQRSTVWXZ23456789';
  v_bytes bytea;
  v_pairs jsonb;
begin
  if auth.uid() is null then
    raise exception 'share:signIn';
  end if;
  if p_name is null or length(trim(p_name)) not between 1 and 60 then
    raise exception 'share:name';
  end if;
  if p_pairs is null or jsonb_typeof(p_pairs) <> 'array' or jsonb_array_length(p_pairs) < 3 then
    raise exception 'share:tooFew';
  end if;
  if jsonb_array_length(p_pairs) > 200 then
    raise exception 'share:tooMany';
  end if;

  -- Keep the two words and nothing else that was sent.
  select jsonb_agg(jsonb_build_object('crew', trim(x->>'crew'), 'imposter', trim(x->>'imposter')))
  into v_pairs
  from jsonb_array_elements(p_pairs) as x
  where length(trim(x->>'crew')) between 1 and 40
    and length(trim(x->>'imposter')) between 1 and 40
    and lower(trim(x->>'crew')) <> lower(trim(x->>'imposter'));
  if v_pairs is null or jsonb_array_length(v_pairs) <> jsonb_array_length(p_pairs) then
    raise exception 'share:tooFew';
  end if;
  if public.has_rude_word(p_name) or exists (
    select 1 from jsonb_array_elements(v_pairs) as x
    where public.has_rude_word(x->>'crew') or public.has_rude_word(x->>'imposter')
  ) then
    raise exception 'share:rude';
  end if;

  -- One at a time per player, so the limit holds.
  perform pg_advisory_xact_lock(hashtext('share_word_pack'), hashtext(auth.uid()::text));
  if (select count(*) from public.shared_word_packs where owner = auth.uid()) >= 20 then
    raise exception 'share:limit';
  end if;

  loop
    v_bytes := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex');
    -- Bytes 6 and 8 of a uuid are partly fixed, so take the first 6 of one and 2 of the other.
    select string_agg(substr(v_alphabet, get_byte(v_bytes, i) % 28 + 1, 1), '')
    into v_code
    from unnest(array[0, 1, 2, 3, 4, 5, 16, 17]) as i;
    begin
      insert into public.shared_word_packs (code, owner, name, pairs)
      values (v_code, auth.uid(), trim(p_name), v_pairs);
      return v_code;
    exception when unique_violation then
      null; -- that code is taken, try another
    end;
  end loop;
end;
$$;

create or replace function public.get_shared_pack(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', name, 'pairs', pairs, 'mine', coalesce(owner = auth.uid(), false)
  )
  from public.shared_word_packs
  where code = p_code and (not hidden or owner = auth.uid());
$$;

create or replace function public.report_shared_pack(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Locks the pack, so reports arriving together are counted properly.
  perform 1 from public.shared_word_packs where code = p_code for update;
  if not found then
    return false;
  end if;
  if auth.uid() is null and (
    select count(*) from public.shared_pack_reports where code = p_code and reporter is null
  ) >= 20 then
    return true;
  end if;
  insert into public.shared_pack_reports (code, reporter)
  values (p_code, auth.uid())
  on conflict do nothing;
  update public.shared_word_packs
  set hidden = true
  where code = p_code and not reviewed and (
    select count(*) from public.shared_pack_reports
    where code = p_code and reporter is not null and reporter <> owner
  ) >= 3;
  return true;
end;
$$;

create or replace function public.remove_shared_pack(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shared_word_packs where code = p_code and owner = auth.uid();
  return found;
end;
$$;

revoke all on function public.share_word_pack(text, jsonb) from public, anon;
revoke all on function public.get_shared_pack(text) from public;
revoke all on function public.report_shared_pack(text) from public;
revoke all on function public.remove_shared_pack(text) from public, anon;
grant execute on function public.share_word_pack(text, jsonb) to authenticated;
grant execute on function public.remove_shared_pack(text) to authenticated;
grant execute on function public.get_shared_pack(text) to anon, authenticated;
grant execute on function public.report_shared_pack(text) to anon, authenticated;

create or replace view public.v_reported_packs with (security_invoker = true) as
select p.code, p.name, p.pairs, p.hidden, p.reviewed, p.created_at,
  count(r.code) as reports, count(r.reporter) as signed_in_reports
from public.shared_word_packs p
join public.shared_pack_reports r on r.code = p.code
group by p.code
order by p.reviewed, reports desc;
revoke all on public.v_reported_packs from public, anon, authenticated;
grant select, update, delete on public.shared_word_packs to service_role;
grant select on public.shared_pack_reports, public.v_reported_packs to service_role;
