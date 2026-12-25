/**
 * Checks a join pass: a short-lived note from the sign-in worker saying "this is Discord user X, for
 * table Y". `workers/party-jwt.ts` writes them. How to change the key: docs/SECURITY.md.
 */
export const PASS_AUDIENCE = 'imposter-party'
/** The two workers' clocks may differ by this much. */
const CLOCK_SLACK_S = 30

const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const parse = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as Record<string, unknown>

async function signedBy(secret: string, signed: string, signature: Uint8Array<ArrayBuffer>): Promise<boolean> {
  const encode = (text: string) => new TextEncoder().encode(text)
  const key = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  return crypto.subtle.verify('HMAC', key, signature, encode(signed))
}

/** The pass's own id and end time when it is good for this person at this table, else null. */
export async function checkJoinPass(
  pass: string,
  /** The current key, and the one before it while a change is under way. */
  secrets: string[],
  expected: { userId: string; room: string }
): Promise<{ id: string; until: number } | null> {
  try {
    const [head, body, signature, extra] = pass.split('.')
    if (!head || !body || !signature || extra !== undefined || parse(head).alg !== 'HS256') return null
    const bytes = fromBase64Url(signature)
    let genuine = false
    for (const secret of secrets) genuine ||= await signedBy(secret, `${head}.${body}`, bytes)
    if (!genuine) return null

    const { sub, aud, room, iat, exp, jti } = parse(body)
    if (sub !== expected.userId || aud !== PASS_AUDIENCE || room !== expected.room) return null
    if (typeof iat !== 'number' || typeof exp !== 'number' || typeof jti !== 'string' || !jti) return null
    const now = Date.now() / 1000
    if (now > exp + CLOCK_SLACK_S || iat > now + CLOCK_SLACK_S) return null
    return { id: jti, until: (exp + CLOCK_SLACK_S) * 1000 }
  } catch {
    return null
  }
}
