import { CUES, type CueId } from '@/lib/cues'
import { buzz, BUZZES, type BuzzId } from '@/lib/haptics'
import { notesAt, stepLength, STEPS, type Mood } from '@/lib/music'
import { onSoundSettings, soundSettings } from '@/lib/sound-settings'
import { playNote } from '@/lib/synth'
import { themeSoundRate } from '@/lib/theme'

const FADE = 1.4
/** Notes are handed over this far ahead, so a busy moment on the page does not trip the beat. */
const AHEAD = 0.35

type Desk = { ctx: AudioContext; music: GainNode; effects: GainNode }
type Playing = { mood: Mood; bus: GainNode; step: number; next: number }

let desk: Desk | null = null
let touched = false
let wanted: Mood | null = null
let playing: Playing | null = null
let timer: ReturnType<typeof setInterval> | undefined

/** Browsers and Discord only allow sound after a press, so nothing is made before the first one. */
function open(): Desk | null {
  if (desk || !touched || typeof AudioContext === 'undefined') return desk
  const ctx = new AudioContext()
  const limit = ctx.createDynamicsCompressor()
  limit.connect(ctx.destination)
  const music = ctx.createGain()
  const effects = ctx.createGain()
  music.connect(limit)
  effects.connect(limit)
  desk = { ctx, music, effects }
  return desk
}

/** Matches what is playing to the settings, the phase, and whether anyone is looking. */
function sync(): void {
  const { on, music, effects } = soundSettings()
  const d = on ? open() : desk
  if (!d) return
  d.music.gain.value = music * 0.7
  d.effects.gain.value = effects
  const awake = on && document.visibilityState === 'visible'
  if (awake) void d.ctx.resume().catch(() => {})
  else void d.ctx.suspend().catch(() => {})
  setTune(d, awake && music > 0 ? wanted : null)
}

function setTune(d: Desk, mood: Mood | null): void {
  if (playing?.mood === mood || (!playing && !mood)) return
  const now = d.ctx.currentTime
  if (playing) {
    const old = playing.bus
    old.gain.cancelScheduledValues(now)
    old.gain.setValueAtTime(old.gain.value, now)
    old.gain.linearRampToValueAtTime(0, now + FADE)
    setTimeout(() => old.disconnect(), FADE * 1000 + 500)
    playing = null
  }
  if (!mood) {
    clearInterval(timer)
    timer = undefined
    return
  }
  const bus = d.ctx.createGain()
  bus.gain.setValueAtTime(0, now)
  bus.gain.linearRampToValueAtTime(1, now + FADE)
  bus.connect(d.music)
  playing = { mood, bus, step: 0, next: now + 0.1 }
  timer ??= setInterval(() => write(d), 100)
}

function write(d: Desk): void {
  const p = playing
  if (!p || d.ctx.state !== 'running') return
  // After a long stall, carry on from here and don't rush to catch up.
  if (p.next < d.ctx.currentTime - 0.5) p.next = d.ctx.currentTime + 0.05
  const rate = themeSoundRate()
  while (p.next < d.ctx.currentTime + AHEAD) {
    for (const note of notesAt(p.mood, p.step, Math.floor(p.step / STEPS))) playNote(d.ctx, p.bus, note, p.next, rate)
    p.next += stepLength(p.mood, p.step)
    p.step += 1
  }
}

let listening = false
/** Safe to call more than once. */
export function startSound(): void {
  if (listening || typeof document === 'undefined') return
  listening = true
  const touch = () => {
    touched = true
    sync()
  }
  document.addEventListener('pointerup', touch)
  document.addEventListener('keydown', touch)
  document.addEventListener('visibilitychange', sync)
  onSoundSettings(sync)
}

export function setMusic(mood: Mood | null): void {
  wanted = mood
  sync()
}

/** One moment in the game: its sound, and its buzz if it has one. */
export function cue(id: CueId): void {
  const { on, effects, buzz: level } = soundSettings()
  if (id in BUZZES) buzz(id as BuzzId, level)
  if (!on || effects === 0 || !desk || desk.ctx.state !== 'running') return
  const rate = themeSoundRate()
  for (const note of CUES[id]) playNote(desk.ctx, desk.effects, note, desk.ctx.currentTime + 0.01, rate)
}
