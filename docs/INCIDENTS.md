# Security incidents

Something leaked, somebody got in, or a report says they could. For the game simply being down, see [OUTAGES.md](./OUTAGES.md).

## How bad is it?

| Level | It is this when | Do |
|---|---|---|
| **Critical** | Somebody else's personal data can be read or changed, or a secret is out | Everything below, now |
| **High** | Seats, names or roles can be taken or seen | Steps 1 to 5, within the day |
| **Medium** | One table can be spoiled, or a ban avoided | A ticket for this month |
| **Low** | No way to use it | A ticket |

Unsure between two? Take the worse one until you know.

## In order

1. **Write down the time** and what you know. Keep adding to it: it becomes the write-up.
2. **Stop it.** The quickest that works:

   | What | How |
   |---|---|
   | One part of the game | Switch it off in `feature_flags` ([FLAGS.md](./FLAGS.md)). Works within two minutes, after a reload. |
   | A secret is out | Change it ([SECRETS.md](./SECRETS.md)). |
   | Player data can be read | In Supabase's SQL editor: `revoke all on table public.the_table from anon, authenticated;`. If you do not know which, pause the project. Tables keep working without it. |
   | A bad version of the site or server | Go back ([DEPLOY.md](./DEPLOY.md)). |
   | All of it | Cloudflare → the game's worker → disable its address. The page then says the game is unreachable. |

3. **Keep the traces.** Cloudflare's log is gone after a week at most, Supabase's after a day. Copy what matters somewhere private first.
4. **Find out who was affected:** since when, which data, how many people. [DATA.md](./DATA.md) says what is where.
5. **Fix it**, with a test that fails without the fix. Until it is live, call the pull request something dull: the repository is public.
6. **Tell people**, with the texts below.
7. **Write it up** within a week.

### When the law wants to know

If personal data got out and that could hurt somebody, UK and EU rules give **72 hours from the moment you know** to tell the regulator (in the UK, [the ICO](https://ico.org.uk/for-organisations/report-a-breach/)), and the people themselves without delay if the risk is high. Write it down even when you decide not to report. Humza decides. This is not legal advice.

## Texts

> **To the person who reported it:** Thank you. We could repeat it, and we are treating it as [level]. We expect a fix by [day] and will tell you when it is live. Please keep it to yourself until then.

> **To players, still going on:** We found a security problem in Imposter and switched [part] off while we fix it. You do not have to do anything. Next update by [time].

> **To players whose data was involved:** On [day] somebody could see [exactly which data] of your Imposter account. They could not see [password, email…]. We closed it on [day]. [What to do, or: You do not have to do anything.] We are sorry. Questions: [address].

> **Afterwards:** From [day] to [day], [what was possible] in Imposter. It is fixed. [How many people, or: We found no sign that anybody used it.] What happened and what we changed: [link].

Never say "we take security seriously", never guess, and never say "no data was affected" unless you checked.

## The write-up

Keep it private if it names people or shows a hole that is still open.

```markdown
# [What happened, in one line]

- Level, and who was affected:
- Started / noticed / stopped / fixed (UTC):
- How we noticed. Could we have known earlier?

## What happened
In order, with times.

## Why
Keep asking why until the answer is something we can change. Not a person's name.

## What changes
| What | Ticket | By |
|---|---|---|

## What went well
```

## Rehearsed

**25 December 2026, on paper, by Claude alone.** Humza has not walked through it yet.

*"I can read everybody's rounds with the public key from your page."*

| Step | What we found |
|---|---|
| Is it true? | `tests/database-access.test.ts` tries exactly that for every table. To check the live one: the same request with the public key. |
| Stop it | The `revoke` line above was run on a copy of the database: the hole closes, and a table still plays, because the game works without the database. |
| Traces | Supabase keeps only a day on the free plan. The first version of this page had "find out who was affected" before "keep the traces". They are now the other way round. |
| Tell people | Names and email addresses of affected players can be listed in Supabase, but there is **nothing that sends email**. For now the text goes on the front page and in Discord. |
| The person who reported it | GitHub's private reports were **switched off** for this repository, so the old SECURITY.md pointed at a button that was not there. |
