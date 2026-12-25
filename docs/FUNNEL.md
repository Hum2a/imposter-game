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
