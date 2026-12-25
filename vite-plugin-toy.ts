import { getSpecimenFrameProps } from '@hum2a/playground'
import type { Plugin } from 'vite'

const ID = 'virtual:toy'

/** The one piece of the playground archive we show: `/about`. See docs/PLAYGROUND.md. */
export async function toy() {
  const frame = await getSpecimenFrameProps('party-join-handoff')
  const still = await getSpecimenFrameProps('party-join-handoff', { forceReducedMotion: true })
  if (!frame || !still) throw new Error('The playground no longer has party-join-handoff (docs/PLAYGROUND.md)')
  return { frame, still: still.srcDoc }
}

/** Puts that piece into the page while building. The package itself is half a megabyte and stays out. */
export function toyPlugin(): Plugin {
  return {
    name: 'playground-toy',
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    load: async (id) => (id === `\0${ID}` ? `export default ${JSON.stringify(await toy())}` : undefined),
  }
}
