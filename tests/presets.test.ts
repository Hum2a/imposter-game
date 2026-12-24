import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PRESETS, PRESET_IDS, presetFor } from '../src/data/presets.ts'
import { joinAll, makeRoom, send } from './helpers/room-harness.ts'

test('Classic is exactly what a new room starts with', () => {
  assert.deepEqual(makeRoom().state.gameSettings, PRESETS.classic)
  assert.equal(presetFor(makeRoom().state.gameSettings), 'classic')
})

test('every preset is applied whole, in one update, whatever came before', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const room = makeRoom()
  const conns = await joinAll(room, ['host', 'guest'])
  const guest = conns.get('guest')!
  for (const id of [...PRESET_IDS, ...PRESET_IDS.toReversed()]) {
    const before = guest.states().length
    await send(room, conns.get('host')!, { type: 'SET_GAME_SETTINGS', ...PRESETS[id] })
    assert.deepEqual(room.state.gameSettings, PRESETS[id], `${id} survives the server's limits`)
    assert.equal(guest.states().length, before + 1)
    assert.equal(presetFor(guest.lastState().gameSettings), id, 'guests see the same preset')
  }
})

test('any single change makes it custom', () => {
  for (const id of PRESET_IDS) {
    for (const [key, value] of Object.entries(PRESETS[id])) {
      const changed = { ...PRESETS[id], [key]: typeof value === 'number' ? value + 1 : !value }
      assert.notEqual(presetFor(changed), id, `${id}.${key}`)
    }
  }
})
