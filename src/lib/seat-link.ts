let taken: string | null | undefined

/**
 * The code in a "play on another device" link. It is a secret, so it travels in the
 * part of the address that browsers never send, and leaves the address bar at once.
 */
export function takeSeatCodeFromUrl(): string | null {
  if (taken !== undefined) return taken
  const { hash, pathname, search } = window.location
  taken = /^#seat=([A-Z0-9]{16})$/.exec(hash)?.[1] ?? null
  if (hash.startsWith('#seat=')) {
    window.history.replaceState(window.history.state, '', pathname + search)
  }
  return taken
}

export function seatLink(room: string, code: string): string {
  return `${window.location.origin}/play?room=${encodeURIComponent(room)}#seat=${code}`
}
