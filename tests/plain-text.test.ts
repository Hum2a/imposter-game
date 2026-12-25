import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { discordLinkedAvatarUrl, parseDiscordLinkedAvatar } from '../src/lib/discord-avatar-token.ts'
import { AVATAR_PRESETS, webAvatarTokenFromPresetId } from '../src/data/avatar-presets.ts'
import { knownPicture, plainText } from '../server/src/plain-text.ts'
import { connect, makeRoom, send } from './helpers/room-harness.ts'

test('hidden and direction-turning characters go, real writing stays', () => {
  for (const [raw, clean] of [
    ['ad\u202Eda', 'adda'], ['a\u200Bd\u2066a\uFEFF', 'ada'], ['\u3164\u2800\u00AD', ''], ['a\u0000\u001Bb', 'ab'], ['a\u{E0041}b', 'ab'],
    ['two\nlines', 'two lines'], ['Z\u0300\u0301\u0302\u0303\u0304\u0305', 'Z\u0300\u0301\u0302'], ['a\u200Db', 'ab'],
  ] as const) assert.equal(plainText(raw), clean, JSON.stringify(raw))
  for (const name of ['José', 'Zoë 👩‍🚀', '👨‍👩‍👧', '👍🏽', 'مريم', 'שרה', 'सुनीता', 'ສະບາຍ', '山田', 'Nguyễn', '<b>bold</b>', "O'Neil"]) assert.equal(plainText(name), name)
})

test('a picture is one the game knows, never an address', () => {
  const hash = 'a_0123456789abcdef0123456789abcdef'
  const known = ['s:01234', hash, hash.slice(2), `d:123456789012345678:${hash}`, ...AVATAR_PRESETS.map((p: { id: string }) => webAvatarTokenFromPresetId(p.id))]
  for (const token of known) assert.equal(knownPicture(token), token)
  for (const token of ['../attachments/1/2/rude.png?', 'https://evil.example/x.png', '//evil.example/x', 'javascript:alert(1)', 'data:image/svg+xml,<svg>', `d:123456:../../attachments/1/x`, `${hash}/../../x`, 's:1', 'p:../x']) {
    assert.equal(knownPicture(token), '', token)
    assert.equal(parseDiscordLinkedAvatar(token), null, token)
  }
  assert.equal(discordLinkedAvatarUrl('123456', hash, 64), `https://cdn.discordapp.com/avatars/123456/${hash}.gif?size=64`)
})

test('the table gets the clean version, and an invisible name still gets a chair', async () => {
  const room = makeRoom()
  await send(room, connect(room), { type: 'JOIN', userId: 'a', name: '\u202Eada', avatar: '../attachments/1/2/rude' })
  await send(room, connect(room), { type: 'JOIN', userId: 'b', name: '\u3164\u3164' })
  assert.deepEqual([room.state.players.a.name, room.state.players.a.avatar, room.state.players.b.name], ['ada', '', 'Guest'])
})

test('nothing in the code turns text into markup or runs it', () => {
  const risky = /dangerouslySetInnerHTML|\.(?:inner|outer)HTML\s*=|insertAdjacentHTML|document\.write|\beval\(|new Function\(|srcDoc=/
  const files = ['src', 'server/src', 'workers'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f}`))
  const found = files.filter((f) => /\.tsx?$/.test(f) && !f.includes('node_modules') && risky.test(readFileSync(f, 'utf8')))
  // The toy's own page, from its package, in a locked-in frame. Nothing a player typed goes in.
  assert.deepEqual(found.map((f) => f.replaceAll('\\', '/')), ['src/components/fun/PlaygroundFrame.tsx'], 'if another is needed, clean the text first and list the file here')
})
