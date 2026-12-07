import { useCallback, useEffect, useState } from 'react'

/**
 * Full screen for the board, and keeping it awake.
 *
 * Where the Fullscreen API is missing (iPhone, some smart-board browsers) the
 * element is instead stretched over the page by CSS (`.is-pseudo-full`) - the
 * teacher gets the same big view either way, and Esc leaves both.
 */
export function useFullscreen<T extends HTMLElement>(ref: React.RefObject<T>) {
  const [native, setNative] = useState(false)
  const [pseudo, setPseudo] = useState(false)

  useEffect(() => {
    const onChange = () => setNative(Boolean(ref.current) && document.fullscreenElement === ref.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [ref])

  useEffect(() => {
    if (!pseudo) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPseudo(false)
    }
    document.addEventListener('keydown', onKey)
    document.documentElement.classList.add('has-pseudo-full')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.classList.remove('has-pseudo-full')
    }
  }, [pseudo])

  const toggle = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined)
      return
    }
    if (pseudo) {
      setPseudo(false)
      return
    }
    const element = ref.current
    if (element?.requestFullscreen) {
      try {
        await element.requestFullscreen()
        return
      } catch {
        /* refused or not allowed here: stretch it instead */
      }
    }
    setPseudo(true)
  }, [pseudo, ref])

  return { active: native || pseudo, pseudo, toggle }
}

/** Keeps the screen from dimming while `on` - a timer on the projector. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        /* battery saver or a browser that says no: the screen may dim */
      }
    }
    // The lock is dropped whenever the tab is hidden; take it again on return.
    const onVisible = () => {
      if (!stopped && document.visibilityState === 'visible') void request()
    }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [on])
}

/** State kept in this browser, so a reload in the middle of a lesson loses nothing. */
export function usePersistent<T>(key: string, initial: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* private mode: kept for this page only */
    }
  }, [key, value])
  return [value, setValue]
}
