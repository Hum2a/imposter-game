# 002: Tables sleep whenever no clock runs

**Date:** 25 December 2026 · **Ticket:** PRJ-2012

## Why

The free plan counts how long tables are awake: about 29 table-hours a day. A lobby left open in a tab used them up.

## What we do

The table lets Cloudflare put it to sleep. Everything worth keeping is in its snapshot, long waits are alarms (`server/src/wakeups.ts`), and Cloudflare answers the page's knock without waking anybody.

## What it costs

Memory is gone after each sleep. Whoever adds memory to `server/src/room.ts` has to save it, or be fine to lose it. `tests/sleep.test.ts` checks.

## What else we looked at

Sleeping while clocks run too. Alarms may ring late, and a clue clock that is late feels broken.

## When to look again

When clocks use up the day anyway ([CAPACITY.md](../CAPACITY.md)).
