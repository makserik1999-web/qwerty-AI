import { useSyncExternalStore } from 'react'

/**
 * The tools' and games' sounds, made in the browser with WebAudio: no files
 * to download, nothing to license, the same few notes everywhere.
 *
 * One mute switch for all of them, remembered on this device - a teacher who
 * silenced the board in one tool does not want the next one to ring.
 */

export type SoundName = 'tick' | 'click' | 'chime' | 'alarm' | 'success' | 'fail' | 'roll' | 'flip' | 'win'

const MUTE_KEY = 'akron.sound.muted'
let muted = readMuted()
const listeners = new Set<() => void>()
let context: AudioContext | null = null

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function setMuted(value: boolean) {
  muted = value
  try {
    window.localStorage.setItem(MUTE_KEY, value ? '1' : '0')
  } catch {
    /* remembered for this page only */
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The mute switch, for a button. */
export function useMuted(): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => muted, () => false)
  return [value, setMuted]
}

function audio(): AudioContext | null {
  if (!context) {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    context = new Ctor()
  }
  if (context.state === 'suspended') void context.resume()
  return context
}

function tone(
  ctx: AudioContext,
  freq: number,
  at: number,
  duration: number,
  { type = 'sine', volume = 0.18, slideTo }: { type?: OscillatorType; volume?: number; slideTo?: number } = {},
) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, at)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + duration)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + duration + 0.02)
}

/** Play one of the sounds, unless muted. Safe to call anywhere. */
export function play(name: SoundName) {
  if (muted) return
  const ctx = audio()
  if (!ctx) return
  const t = ctx.currentTime
  switch (name) {
    case 'tick':
      tone(ctx, 1500, t, 0.03, { type: 'square', volume: 0.05 })
      break
    case 'click':
      tone(ctx, 900, t, 0.05, { type: 'triangle', volume: 0.08 })
      break
    case 'chime':
      ;[1047, 1319, 1568].forEach((f, i) => tone(ctx, f, t + i * 0.16, 0.7, { volume: 0.16 }))
      break
    case 'alarm':
      for (let r = 0; r < 3; r++) {
        ;[1568, 1319, 1568].forEach((f, i) => tone(ctx, f, t + r * 0.9 + i * 0.18, 0.4, { type: 'triangle', volume: 0.2 }))
      }
      break
    case 'success':
      tone(ctx, 784, t, 0.18, { type: 'triangle' })
      tone(ctx, 1175, t + 0.12, 0.32, { type: 'triangle' })
      break
    case 'fail':
      tone(ctx, 330, t, 0.25, { type: 'sawtooth', volume: 0.08, slideTo: 220 })
      break
    case 'roll':
      for (let i = 0; i < 6; i++) tone(ctx, 300 + Math.random() * 500, t + i * 0.07, 0.05, { type: 'square', volume: 0.05 })
      break
    case 'flip':
      tone(ctx, 600, t, 0.35, { type: 'triangle', volume: 0.1, slideTo: 1400 })
      break
    case 'win':
      ;[523, 659, 784, 1047].forEach((f, i) => tone(ctx, f, t + i * 0.13, 0.35, { type: 'triangle', volume: 0.18 }))
      tone(ctx, 1047, t + 0.55, 0.8, { type: 'sine', volume: 0.16 })
      break
  }
}
