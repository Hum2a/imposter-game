import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { joinAll, makeRoom, restartRoom, send, startWithWords } from './helpers/room-harness.ts'
import { spinWheel, WHEEL, WHEEL_IDS, type WheelId } from '../server/src/game-rules.ts'
import { WHEEL_IDS as CLIENT_IDS } from '../src/types/game.ts'
import { PRESETS } from '../src/data/presets.ts'

const IDS = ['ada', 'bob', 'cat', 'dan']

async function finishedRound(t: TestContext, settings: Record<string, unknown> = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const storage = new Map<string, string>()
  const room = makeRoom({}, storage)
  const conns = await joinAll(room, IDS)
  const host = conns.get('ada')!
  await send(room, host, { type: 'SET_GAME_SETTINGS', wheel: true, ...settings })
  await startWithWords(room, conns)
  room.finishRound('crew', 'caught_imposter')
  return { room, conns, host, storage }
}

test('client and server share the same wheel', () => {
  assert.deepEqual([...CLIENT_IDS], WHEEL_IDS)
})

test('the wheel only offers rules that change something', () => {
  const offered = (settings: Record<string, unknown>, players: number, anyPoints: boolean) => {
    const seen = new Set<WheelId | null>()
    for (let i = 0; i < 100; i++) {
      seen.add(spinWheel(settings, { players, anyPoints }, [], () => i / 100))
    }
    return [...seen].sort()
  }
  assert.deepEqual(offered(PRESETS.classic, 7, true), [...WHEEL_IDS].sort())
  assert.deepEqual(
    offered(PRESETS.classic, 6, false),
    WHEEL_IDS.filter((id) => id !== 'double' && id !== 'stakes').sort()
  )
  assert.ok(!offered({ ...PRESETS.classic, defence: true }, 7, true).includes('lastWords'))
  const all = Object.assign({}, PRESETS.classic, ...Object.values(WHEEL))
  assert.deepEqual(offered(all, 7, true), [null])
  for (let i = 0; i < 100; i++) {
    assert.notEqual(
      spinWheel(PRESETS.classic, { players: 7, anyPoints: true }, ['quick'], () => i / 100),
      'quick'
    )
  }
})

test('everyone sees the result, the host may respin once, and it lasts one round', async (t) => {
  const { room, conns, host } = await finishedRound(t)
  const first = room.state.wheelNext.id
  assert.deepEqual(conns.get('dan')!.lastState().wheelNext ?? null, room.state.wheelNext)
  await send(room, conns.get('bob')!, { type: 'RESPIN_WHEEL' })
  assert.equal(room.state.wheelNext.id, first, 'only the host')
  await send(room, host, { type: 'RESPIN_WHEEL' })
  const second = room.state.wheelNext.id as WheelId
  assert.notEqual(second, first)
  await send(room, host, { type: 'RESPIN_WHEEL' })
  assert.deepEqual(room.state.wheelNext, { id: second, respun: true })

  const own = { ...room.state.gameSettings }
  await send(room, host, { type: 'NEXT_ROUND' })
  assert.equal(room.state.wheelNow, second)
  assert.deepEqual(room.state.gameSettings, { ...own, ...WHEEL[second] })
  room.finishRound('crew', 'caught_imposter')
  assert.notEqual(room.state.wheelNext.id, second, 'not the same rule twice running')
  await send(room, host, { type: 'BACK_TO_LOBBY' })
  assert.deepEqual(room.state.gameSettings, own)
  assert.equal(room.state.wheelNext, null)
  assert.equal(room.state.wheelNow, null)
})

test('a restart mid wheel round still gives the rules back', async (t) => {
  const { room, host, storage } = await finishedRound(t)
  const own = { ...room.state.gameSettings }
  await send(room, host, { type: 'NEXT_ROUND' })
  await new Promise<void>((resolve) => setImmediate(resolve))
  const next = await restartRoom(storage)
  assert.equal(next.state.wheelNow, room.state.wheelNow)
  next.endGame()
  assert.deepEqual(next.state.gameSettings, own)
})

test('no wheel unless it is switched on', async (t) => {
  const { room } = await finishedRound(t, { wheel: false })
  assert.equal(room.state.wheelNext, null)
})
