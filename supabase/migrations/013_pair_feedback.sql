-- PRJ-1887: what tables think of each word pair, added up.
-- Not applied by the agent. Needs 011 and its `round_result_secret` in the Vault.
-- Until both are in place the vote still shows at reveal, but nothing is stored.
--
-- Counts only: no players, rooms, or words typed by a host.

create table if not exists public.pair_feedback (
  pack_id text not null check (length(pack_id) <= 40),
  word text not null check (length(word) <= 80),
  partner text not null check (length(partner) <= 80),
  easy int not null default 0,
  good int not null default 0,
  hard int not null default 0,
  rounds int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (pack_id, word, partner)
);
create table if not exists public.pair_feedback_receipts (
  receipt_id uuid primary key,
  created_at timestamptz not null default now()
);

-- No policies: only the function below writes, and only the dashboard reads.
alter table public.pair_feedback enable row level security;
alter table public.pair_feedback_receipts enable row level security;
revoke all on public.pair_feedback, public.pair_feedback_receipts from public, anon, authenticated;

create or replace function public.record_pair_feedback(p_payload text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  r jsonb;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'round_result_secret'
  limit 1;
  if v_secret is null or length(v_secret) < 32 then
    return false;
  end if;
  if p_payload is null or p_signature is null
     or length(p_payload) > 1000
     or encode(
          extensions.hmac(convert_to(p_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'),
          'hex'
        ) <> p_signature then
    return false;
  end if;

  r := p_payload::jsonb;
  if r->>'kind' is distinct from 'pair_feedback' then
    return false;
  end if;
  if (r->>'issued_at')::bigint not between
       extract(epoch from now())::bigint - 86400 and extract(epoch from now())::bigint + 300 then
    return false;
  end if;

  -- Each receipt counts once. Expired ones are refused above, so old ids can go.
  delete from public.pair_feedback_receipts where created_at < now() - interval '3 days';
  insert into public.pair_feedback_receipts (receipt_id)
  values ((r->>'receipt_id')::uuid)
  on conflict do nothing;
  if not found then
    return true;
  end if;

  insert into public.pair_feedback as f (pack_id, word, partner, easy, good, hard, rounds)
  values (
    r->>'pack_id', r->>'word', r->>'partner',
    (r->>'easy')::int, (r->>'good')::int, (r->>'hard')::int, 1
  )
  on conflict (pack_id, word, partner) do update
  set easy = f.easy + excluded.easy,
      good = f.good + excluded.good,
      hard = f.hard + excluded.hard,
      rounds = f.rounds + 1,
      updated_at = now();
  return true;
end;
$$;

revoke all on function public.record_pair_feedback(text, text) from public;
grant execute on function public.record_pair_feedback(text, text) to anon, authenticated;

-- Worst first. Open it in the Supabase table editor. Ten votes before a pair is judged.
create or replace view public.v_worst_pairs with (security_invoker = true) as
select
  pack_id, word, partner, rounds,
  easy + good + hard as votes,
  round(100.0 * good / (easy + good + hard)) as good_percent,
  case when easy > hard then 'too easy' when hard > easy then 'too hard' else 'mixed' end as problem
from public.pair_feedback
where easy + good + hard >= 10
order by good_percent, votes desc;
revoke all on public.v_worst_pairs from public, anon, authenticated;
grant select on public.pair_feedback, public.v_worst_pairs to service_role;
