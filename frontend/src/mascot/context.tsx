import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useStore } from '../lib/store'
import type { Emotion } from './engine'
import { mascotPlace, type Place } from './place'

/**
 * Who shows the mascot, and when.
 *
 * The rule from the brief: it appears when the teacher is waiting or
 * something has just happened, and is gone while they work. So a page does
 * not place it - it says what is going on, and the one mascot in the corner
 * (MascotDock) reacts:
 *
 *   show(emotion)          for as long as something lasts (a generation);
 *   hide()                 when it is over;
 *   flash(emotion, ms)     for a moment ("eureka for 2.5 s"), then back to
 *                          whatever was shown before - so the usual order
 *                          `hide(); flash('eureka')` ends with nothing.
 *
 * Where the teacher works - editors, payment, settings - nothing is shown
 * whatever a page asks (place.ts). A new page starts from nothing: what the
 * last page was showing does not follow the teacher around.
 */

export interface Bubble {
  text: string
  /** A button in the bubble: "Ұстаз тарифі" when the limit is reached. */
  action?: { label: string; to: string }
}

export interface Shown {
  emotion: Emotion
  bubble?: Bubble
}

interface Step {
  emotion: Emotion
  ms: number
}

export interface MascotApi {
  /** False when the teacher turned the mascot off in Settings. */
  enabled: boolean
  show: (emotion: Emotion, bubble?: Bubble) => void
  hide: () => void
  flash: (emotion: Emotion, ms?: number, bubble?: Bubble) => void
  /** Several emotions in a row, one bubble over all of them. */
  sequence: (steps: Step[], bubble?: Bubble) => void
  /** A finished piece of work: "Дайын!", or more for the very first one. */
  done: () => void
  /** Something went wrong: a broken generator, no plan, a plan used up. */
  failed: (why: Failure) => void
  /** Told the plan by a page that loaded it, to notice a new subscription. */
  notePlan: (kind: string) => void
}

export type Failure = 'broken' | 'limit' | 'plan'

interface MascotState extends MascotApi {
  current: Shown | null
  /** Only the page's standing mascot is shown - nothing is happening. */
  resting: boolean
  place: Place
}

export const MascotContext = createContext<MascotState | null>(null)

const NOOP: MascotApi = {
  enabled: false,
  show: () => undefined,
  hide: () => undefined,
  flash: () => undefined,
  sequence: () => undefined,
  done: () => undefined,
  failed: () => undefined,
  notePlan: () => undefined,
}

export function useMascot(): MascotApi {
  return useContext(MascotContext) ?? NOOP
}

/** The mascot in the corner for as long as `active` holds. */
export function useMascotWhile(active: boolean, emotion: Emotion) {
  const { show, hide } = useMascot()
  useEffect(() => {
    if (!active) return
    show(emotion)
    return () => hide()
  }, [active, emotion, show, hide])
}

/* What the mascot remembers about a teacher on this device: whether they have
   met, the day of the last greeting, whether anything was made yet, the plan
   last seen. Nothing here decides anything that matters - at worst a greeting
   comes twice on a new laptop. */
interface Memory {
  met?: boolean
  greeted?: string
  made?: boolean
  plan?: string
  /** New features already announced. */
  news?: string[]
}

/* A new feature is announced once, with surprise, on a home-page visit that
   had no greeting - never on top of one. */
const NEWS = [
  { id: 'tools-2026-12', role: 'teacher', text: 'mascot.news.tools', to: '/app/tools' },
  { id: 'games-2026-12', role: 'teacher', text: 'mascot.news.games', to: '/app/games' },
] as const

const MEMORY_KEY = 'akron.mascot.v1'
/** Set at sign-up when a colleague's invite link brought the teacher. */
export const INVITED_KEY = 'akron.mascot.invited'

function readMemory(userId: string): Memory {
  try {
    const all = JSON.parse(window.localStorage.getItem(MEMORY_KEY) || '{}') as Record<string, Memory>
    return all[userId] ?? {}
  } catch {
    return {}
  }
}

function writeMemory(userId: string, change: Partial<Memory>) {
  try {
    const all = JSON.parse(window.localStorage.getItem(MEMORY_KEY) || '{}') as Record<string, Memory>
    all[userId] = { ...all[userId], ...change }
    window.localStorage.setItem(MEMORY_KEY, JSON.stringify(all))
  } catch {
    /* private mode: the mascot just forgets */
  }
}

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}

export function MascotProvider({ children }: { children: React.ReactNode }) {
  const { user } = useStore()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const enabled = user ? user.mascot : true
  const place = mascotPlace(pathname)

  const [held, setHeld] = useState<Shown | null>(null)
  const [flashed, setFlashed] = useState<Shown | null>(null)
  const timer = useRef(0)

  // A new page starts from nothing. Done while rendering, not in an effect,
  // so it happens before the new page's own effects can show something.
  const [path, setPath] = useState(pathname)
  if (path !== pathname) {
    setPath(pathname)
    setHeld(null)
    setFlashed(null)
  }
  useEffect(() => {
    window.clearTimeout(timer.current)
  }, [pathname])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const show = useCallback((emotion: Emotion, bubble?: Bubble) => setHeld({ emotion, bubble }), [])
  const hide = useCallback(() => setHeld(null), [])
  const sequence = useCallback((steps: Step[], bubble?: Bubble) => {
    window.clearTimeout(timer.current)
    const play = (i: number) => {
      if (i >= steps.length) {
        setFlashed(null)
        return
      }
      setFlashed({ emotion: steps[i].emotion, bubble })
      timer.current = window.setTimeout(() => play(i + 1), steps[i].ms)
    }
    play(0)
  }, [])
  const flash = useCallback(
    (emotion: Emotion, ms = 2500, bubble?: Bubble) => sequence([{ emotion, ms }], bubble),
    [sequence],
  )

  const userId = user?.id ?? ''
  const isTeacher = user?.role === 'teacher'
  const done = useCallback(() => {
    const first = userId ? !readMemory(userId).made : false
    if (userId) writeMemory(userId, { made: true })
    if (first) flash('joy', 3500, { text: t('mascot.firstMade') })
    else flash('eureka', 2500, { text: t('mascot.ready') })
  }, [flash, t, userId])
  const failed = useCallback(
    (why: Failure) => {
      if (why === 'limit' || why === 'plan') {
        flash('sad', 7000, {
          text: t(why === 'plan' ? 'mascot.plan' : 'mascot.limit'),
          // The plans are a teacher's; a student has no billing page to go to.
          action: isTeacher ? { label: t('mascot.limitAction'), to: '/app/billing' } : undefined,
        })
      } else {
        flash('angry', 4000, { text: t('mascot.failed') })
      }
    },
    [flash, isTeacher, t],
  )
  const notePlan = useCallback(
    (kind: string) => {
      if (!userId) return
      const before = readMemory(userId).plan
      writeMemory(userId, { plan: kind })
      // A teacher seen before on another footing, now on Ұстаз: the payment
      // went through. Joy for the payment, love for the thank-you.
      if (before && before !== 'ustaz' && kind === 'ustaz') {
        sequence(
          [
            { emotion: 'joy', ms: 2500 },
            { emotion: 'love', ms: 3500 },
          ],
          { text: t('mascot.subscribed') },
        )
      }
    },
    [sequence, t, userId],
  )

  /* The greeting, on the home page: the first visit ever, or the first of
     the day before noon. A teacher a colleague invited is greeted with love. */
  const greetedFor = useRef('')
  useEffect(() => {
    if (place !== 'home' || !user || !enabled || greetedFor.current === user.id) return
    greetedFor.current = user.id
    const memory = readMemory(user.id)
    const day = today()
    if (!memory.met) {
      let invited = false
      try {
        invited = window.localStorage.getItem(INVITED_KEY) === '1'
        window.localStorage.removeItem(INVITED_KEY)
      } catch {
        /* nothing stored */
      }
      writeMemory(user.id, { met: true, greeted: day })
      if (invited) flash('love', 4500, { text: t('mascot.hello.invited', { name: user.name }) })
      else flash('hello', 4000, { text: t('mascot.hello.first', { name: user.name }) })
    } else if (memory.greeted !== day && new Date().getHours() < 12) {
      writeMemory(user.id, { greeted: day })
      flash('hello', 3500, { text: t('mascot.hello.morning', { name: user.name }) })
    } else {
      const fresh = NEWS.find((item) => item.role === user.role && !(memory.news ?? []).includes(item.id))
      if (fresh) {
        writeMemory(user.id, { news: [...(memory.news ?? []), fresh.id] })
        flash('surprise', 7000, {
          text: t(fresh.text),
          action: { label: t('mascot.news.open'), to: fresh.to },
        })
      }
    }
  }, [enabled, flash, place, t, user])

  const routeDefault: Shown | null = place === 'home' ? { emotion: 'idle' } : null
  const current = !enabled || place === 'never' ? null : (flashed ?? held ?? routeDefault)
  const resting = current !== null && !flashed && !held

  const value = useMemo<MascotState>(
    () => ({ enabled, show, hide, flash, sequence, done, failed, notePlan, current, resting, place }),
    [enabled, show, hide, flash, sequence, done, failed, notePlan, current, resting, place],
  )
  return <MascotContext.Provider value={value}>{children}</MascotContext.Provider>
}

/** What a failed request means to the mascot: broken, a used-up plan, or nothing. */
export function failureOf(error: unknown): Failure | null {
  const record = (error ?? {}) as { status?: unknown; reason?: unknown; code?: unknown }
  const code = String(record.reason || record.code || '')
  if (code === 'plan_required') return 'plan'
  if (code === 'plan_exhausted' || code === 'fair_use_reached') return 'limit'
  const status = typeof record.status === 'number' ? record.status : null
  if (status === 0 || (status !== null && status >= 500)) return 'broken'
  return null
}
