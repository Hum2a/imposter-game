export type ShareResult = 'shared' | 'cancelled' | 'failed'

type Sharer = { share?: (data: { text: string; url: string }) => Promise<void> }

/** Whether this device has a share menu. Without one, only the copy buttons show. */
export const canShare = (nav: Sharer = navigator) => typeof nav.share === 'function'

/** Opens the device's share menu. The caller copies the link when this fails. */
export async function shareInvite(
  text: string,
  url: string,
  nav: Sharer = navigator
): Promise<ShareResult> {
  if (!nav.share) return 'failed'
  try {
    await nav.share({ text, url })
    return 'shared'
  } catch (e) {
    // Closing the menu is not a failure.
    return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'failed'
  }
}
