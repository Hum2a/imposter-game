/** Last month's uptime, from how long each `downtime` issue was open (docs/UPTIME.md). Reads the issues as JSON from stdin. */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** The share of a month the game should be up. */
export const GOAL = 0.995

/**
 * @param {{ createdAt: string, closedAt: string | null }[]} issues
 * @param {Date} now any moment in the month after the one reported
 */
export function report(issues, now) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  // Two issues open at once are one outage.
  const spells = issues
    .map((i) => [Math.max(start, Date.parse(i.createdAt)), Math.min(end, i.closedAt ? Date.parse(i.closedAt) : end)])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0])
  let down = 0
  let until = start
  for (const [from, to] of spells) {
    down += Math.max(0, to - Math.max(from, until))
    until = Math.max(until, to)
  }
  const budget = (end - start) * (1 - GOAL)
  const minutes = (ms) => Math.round(ms / 60_000)
  const month = new Date(start).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const up = ((1 - down / (end - start)) * 100).toFixed(2)
  const left = budget - down
  return {
    title: `Uptime in ${month}: ${up}%`,
    body: [
      `Down for ${minutes(down)} minutes in ${spells.length} ${spells.length === 1 ? 'spell' : 'spells'}. The goal of ${GOAL * 100}% allows ${minutes(budget)}.`,
      left >= 0
        ? `${minutes(left)} minutes of the allowance were left over, so carry on as usual.`
        : `That is ${minutes(-left)} minutes too many. Fix the cause of the longest one before adding anything new.`,
      'How this is counted: docs/UPTIME.md',
    ].join('\n\n'),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log(JSON.stringify(report(JSON.parse(readFileSync(0, 'utf8')), new Date())))
}
