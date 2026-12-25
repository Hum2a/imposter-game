# Is the game working?

Two sets of anonymous daily totals answer this. **Tables** are counted by the game server, on the web and Discord. **Visits** are counted by the website, to see which invites work.

## Every Monday

In the Supabase SQL editor:

```sql
select note from v_weekly_note;
```

It says in plain words how last week went. Paste it into the week's planning with one line on what you will change. If a line starts with LOOK AT THIS, start there.

For the numbers behind it:

```sql
select * from v_table_funnel_weekly where week >= current_date - 35 order by cut, value, week desc;
```

`cut` is `all`, `place` (web or Discord), `size` (players) or `pack` (`own` = the host's own words).

## How far tables get

| Step | When |
|------|------|
| `seated` | Three people are at the table, so it could start |
| `start` | A round began |
| `clues` | The first clues were shown |
| `vote` | A vote opened |
| `finish` | A round had a winner |
| `rematch` | Another round started after one finished |

Each counts once per table until everybody leaves. A table that reaches a step has every step before it. Size and pack are the ones in its first round. Practice against bots is not counted. Nothing says who, where or which words.

## Alerts

The **Alerts** workflow looks once a day and fails, and GitHub emails you, when a step lost 15 points or more in the last 7 days against the 28 before, with at least 30 tables on both sides.

1. `select * from v_table_drops;` shows the step, the place and both percentages.
2. `select * from v_table_funnel_weekly` shows whether it is one pack or one table size.
3. Play to that step yourself, on that place.
4. Look at what was released that week: `git log --since='10 days ago' --oneline`.

The game server counts only when it was deployed with the Supabase address and key, which `npm run deploy` passes on. Local games never count. GitHub stops scheduled workflows after 60 days without a commit, and emails you first.

# Do invites turn into players?

The website adds one to a daily total at each step. It sends the step and where the visit came from, and nothing else: no player, device, room or word. Discord is not counted, because it blocks requests to other sites.

| Step | When |
|------|------|
| `visit` | A tab opens any page |
| `return` | That browser was last here on an earlier day |
| `lobby` | Sat down at a table |
| `start` | A round began (not against bots, not watching) |
| `finish` | That round had a winner |
| `rematch` | Started another round after finishing one |

Each counts once per tab. Sources: `direct`, `link` (copied invite), `qr`, `share` (phone share menu), `tables`, `replay`, `profile`. The first page a tab opens decides it. Browsers that send Do Not Track or Global Privacy Control are left out.

## Weekly look

Every Monday, in the Supabase SQL editor:

```sql
select * from v_funnel_weekly where week >= current_date - 35 order by week desc, visits desc;
```

Ask three things:

1. Which source has the best `finished_per_100_visits`? Put effort there.
2. Where is the biggest drop: visits → sat_down, sat_down → started, started → finished?
3. Is `came_back` growing?

Anybody can call the counter, so a sudden odd spike is more likely a prank than a success.
