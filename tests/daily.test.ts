import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { WORD_PACKS } from '../server/src/word-packs.ts'
import {
  dailyDate,
  dailyNumber,
  dailyScore,
  dailyShareText,
  dailyStreak,
  dailyTables,
  nextDailyAt,
} from '../src/lib/daily.ts'

const DAY = 86_400_000
const day = (n: number) => dailyDate(Date.UTC(2026, 0, 1) + n * DAY)

test('the same date gives the same puzzle, and the day changes at 00:00 UTC', () => {
  assert.deepEqual(dailyTables('2026-12-24'), dailyTables('2026-12-24'))
  assert.notDeepEqual(dailyTables('2026-12-24'), dailyTables('2026-12-25'))
  assert.equal(dailyNumber('2026-01-01'), 1)
  assert.equal(dailyDate(Date.parse('2026-12-24T23:59:59.999Z')), '2026-12-24')
  assert.equal(dailyDate(Date.parse('2026-12-25T00:00:00Z')), '2026-12-25')
  assert.equal(nextDailyAt(Date.parse('2026-12-24T12:00:00Z')), Date.parse('2026-12-25T00:00:00Z'))
})

test('three years of puzzles are all well formed and pairs do not come back too soon', () => {
  const pairs = Object.values(WORD_PACKS).flatMap((p) => p.pairs).length
  const daysPerLap = Math.floor(pairs / 3)
  let lap: string[] = []
  const seats = [0, 0, 0, 0, 0]
  for (let n = 0; n < 1100; n++) {
    const tables = dailyTables(day(n))
    assert.equal(tables.length, 3)
    if (n % daysPerLap === 0) lap = []
    for (const t of tables) {
      assert.equal(new Set(t.seats.map((s) => s.clue)).size, 5, `${day(n)} ${t.word}`)
      assert.equal(new Set(t.seats.map((s) => s.name)).size, 5)
      seats[t.imposter]!++
      const pair = [t.word, t.imposterWord].sort().join('/')
      assert.ok(!lap.includes(pair), `${pair} repeated on ${day(n)}`)
      lap.push(pair)
    }
  }
  assert.ok(Math.min(...seats) > 560, `imposter seats ${seats}`)
})

test('the shared result gives nothing away', () => {
  const tables = dailyTables('2026-12-24')
  const picks = [tables[0]!.imposter, (tables[1]!.imposter + 1) % 5, tables[2]!.imposter]
  assert.equal(dailyScore(tables, picks), 2)
  const text = dailyShareText('2026-12-24', tables, picks, 'https://example.test/daily')
  assert.equal(text, 'Daily Imposter #358 2/3\n🟩🟥🟩\nhttps://example.test/daily')
})

test('streaks survive until a day is missed', () => {
  const days = [day(5), day(6), day(7)]
  assert.equal(dailyStreak(days, day(7)), 3)
  assert.equal(dailyStreak(days, day(8)), 3, 'today is not over yet')
  assert.equal(dailyStreak(days, day(9)), 0)
  assert.equal(dailyStreak([day(3), ...days], day(7)), 3)
  assert.equal(dailyStreak([], day(7)), 0)
})

test('accounts store only their own result, only for today, once', async () => {
  const db = new PGlite()
  await db.exec(`
    create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema public, auth to authenticated;
    alter default privileges in schema public grant all on tables to authenticated;
    insert into auth.users values ('00000000-0000-4000-8000-00000000000a'), ('00000000-0000-4000-8000-00000000000b');
  `)
  const sql = readFileSync(new URL('../supabase/migrations/012_daily_results.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql) // safe to run twice
  const as = async (who: 'a' | 'b') =>
    db.exec(`reset role; set test.uid = '00000000-0000-4000-8000-00000000000${who}'; set role authenticated`)
  const add = (date: string, score = 2, who = 'a') =>
    db.query(
      `insert into daily_results (user_id, puzzle_date, score)
       values ('00000000-0000-4000-8000-00000000000${who}', ${date}, ${score})
       on conflict (user_id, puzzle_date) do nothing`
    )
  const today = `(now() at time zone 'utc')::date`
  await as('a')
  await add(today)
  await add(today, 3)
  await assert.rejects(add(`${today} - 2`), /row-level security/)
  await assert.rejects(add(`${today} + 1`), /row-level security/)
  await assert.rejects(add(today, 1, 'b'), /row-level security/)
  await as('b')
  await assert.rejects(add(today, 4, 'b'), /check constraint/)
  assert.equal((await db.query('select * from daily_results')).rows.length, 0)
  await as('a')
  const { rows } = await db.query<{ score: number }>('select score from daily_results')
  assert.deepEqual(rows, [{ score: 2 }])
  await db.close()
})
