export type PictureResult = 'shared' | 'saved' | 'cancelled'

const asFile = (blob: Blob, name: string) => new File([blob], name, { type: 'image/png' })

/** Whether this device's share menu takes pictures. */
export const canSharePicture = (blob: Blob): boolean =>
  typeof navigator.share === 'function' && navigator.canShare?.({ files: [asFile(blob, 'x.png')] }) === true

export function downloadPicture(blob: Blob, name: string): void {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** Opens the share menu, or downloads the picture when there is none that takes it. */
export async function sharePicture(blob: Blob, name: string): Promise<PictureResult> {
  if (canSharePicture(blob)) {
    try {
      await navigator.share({ files: [asFile(blob, name)] })
      return 'shared'
    } catch (error) {
      // Closing the menu is not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    }
  }
  downloadPicture(blob, name)
  return 'saved'
}
