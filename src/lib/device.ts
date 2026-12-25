export type Device = { memory?: number; cores?: number; saveData?: boolean }

/** Little memory, few cores, or a player saving data. Browsers that say nothing get the benefit of the doubt. */
export const isWeak = ({ memory, cores, saveData }: Device): boolean =>
  saveData === true || (memory !== undefined && (memory <= 2 || (memory <= 4 && cores !== undefined && cores <= 4)))

export function thisDevice(): Device {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  return { memory: n.deviceMemory, cores: n.hardwareConcurrency, saveData: n.connection?.saveData }
}

/** Below this the eye sees stutter. */
export const SMOOTH_FPS = 40
const LOOK_MS = 1500
const EVERY_MS = 6000

/** Two slow looks in a row, so one busy moment does not count. */
export function slowTwice(): (fps: number) => boolean {
  let slow = 0
  return (fps) => {
    slow = fps < SMOOTH_FPS ? slow + 1 : 0
    return slow >= 2
  }
}

/** Above this share of what the browser allows, a phone may close the tab. */
const FULL = 0.75

/** Only Chrome says. Others get the benefit of the doubt. */
export function shortOfMemory(p: { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } } = performance as never): boolean {
  return p.memory !== undefined && p.memory.usedJSHeapSize > p.memory.jsHeapSizeLimit * FULL
}

/** Counts frames now and then while the page is in view, and calls `onSlow` once if it keeps stuttering or runs out of memory. */
export function watchFrames(onSlow: () => void): () => void {
  const isSlow = slowTwice()
  let frame = 0
  let timer = 0
  const look = () => {
    if (shortOfMemory()) return onSlow()
    let frames = 0
    let from = 0
    const count = (now: number) => {
      // A hidden tab gets no frames, which says nothing about the device.
      if (document.hidden) return wait()
      if (!from) from = now
      else frames += 1
      if (now - from < LOOK_MS) {
        frame = requestAnimationFrame(count)
      } else if (isSlow((frames * 1000) / (now - from))) {
        onSlow()
      } else {
        wait()
      }
    }
    frame = requestAnimationFrame(count)
  }
  const wait = () => {
    timer = window.setTimeout(look, EVERY_MS)
  }
  wait()
  return () => {
    cancelAnimationFrame(frame)
    clearTimeout(timer)
  }
}
