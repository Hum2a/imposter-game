/**
 * Writes join passes: "this is Discord user X, for table Y", good for two minutes and one use.
 * The key is the same as the party worker's JOIN_JWT_SECRET, which checks them (server/src/join-jwt.ts).
 */
export const PASS_LIFE_S = 120

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const encode = (text: string) => new TextEncoder().encode(text)
const part = (value: unknown) => base64Url(encode(JSON.stringify(value)))

/** Whose sign-in this is. One made for another app is refused: its owner could use it to pose as that person here. */
export async function discordUserOf(accessToken: string, clientId: string): Promise<string | null> {
  try {
    const res = await fetch('https://discord.com/api/v10/oauth2/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const me = (await res.json()) as { application?: { id?: unknown }; user?: { id?: unknown } }
    return me.application?.id === clientId && typeof me.user?.id === 'string' ? me.user.id : null
  } catch {
    return null
  }
}

export async function writeJoinPass(userId: string, room: string, secret: string): Promise<string> {
  const iat = Math.floor(Date.now() / 1000)
  const body = { sub: userId, aud: 'imposter-party', room, iat, exp: iat + PASS_LIFE_S, jti: crypto.randomUUID() }
  const signed = `${part({ alg: 'HS256', typ: 'JWT' })}.${part(body)}`
  const key = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return `${signed}.${base64Url(new Uint8Array(await crypto.subtle.sign('HMAC', key, encode(signed))))}`
}
