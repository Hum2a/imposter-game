/** Small instruments made in the browser. Nothing is downloaded, and every note is ours. */

export type Voice = 'pluck' | 'bass' | 'pad' | 'horn' | 'thud' | 'noise' | 'hat'

export type Note = {
  voice: Voice
  /** Hz. For noise, the middle of the band that is let through. */
  hz: number
  /** Slides to this pitch. */
  to?: number
  /** Seconds from the start of the sound. */
  at?: number
  /** Seconds. */
  long: number
  /** 0 to 1. */
  loud: number
}

const WAVE: Record<Exclude<Voice, 'noise' | 'hat'>, OscillatorType> = {
  pluck: 'triangle',
  bass: 'triangle',
  pad: 'sine',
  horn: 'sawtooth',
  thud: 'sine',
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>()
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noises.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noises.set(ctx, buffer)
  }
  return buffer
}

export function playNote(ctx: BaseAudioContext, out: AudioNode, note: Note, start: number, rate = 1): void {
  const at = start + (note.at ?? 0)
  const end = at + note.long
  const level = ctx.createGain()
  const slow = note.voice === 'pad' || note.voice === 'horn'
  level.gain.setValueAtTime(0.0001, at)
  level.gain.exponentialRampToValueAtTime(note.loud, at + (slow ? Math.min(0.06, note.long / 3) : 0.004))
  level.gain.exponentialRampToValueAtTime(0.0001, end)
  level.connect(out)

  const filter = ctx.createBiquadFilter()
  filter.connect(level)

  if (note.voice === 'noise' || note.voice === 'hat') {
    const source = ctx.createBufferSource()
    source.buffer = noiseBuffer(ctx)
    source.loop = true
    filter.type = note.voice === 'hat' ? 'highpass' : 'bandpass'
    filter.frequency.setValueAtTime(note.hz, at)
    if (note.to) filter.frequency.exponentialRampToValueAtTime(note.to, end)
    source.connect(filter)
    source.start(at)
    source.stop(end)
    return
  }

  const source = ctx.createOscillator()
  source.type = WAVE[note.voice]
  source.frequency.setValueAtTime(note.hz * rate, at)
  if (note.to) source.frequency.exponentialRampToValueAtTime(note.to * rate, end)
  filter.type = 'lowpass'
  filter.frequency.value = note.voice === 'horn' ? 1100 : 2600
  source.connect(filter)
  source.start(at)
  source.stop(end)
}
