import { useEffect, useRef, useState } from 'react'
import { Button, Input, SegmentedControl } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { formatClock, parseClock } from './logic'
import { ToolFrame } from './kit/ToolFrame'
import { useWakeLock } from './kit/screen'
import { play } from './kit/sound'

type Mode = 'timer' | 'stopwatch'

const PRESETS = [1, 2, 3, 5, 10, 15]

/**
 * Таймер and секундомер, in digits for the back of the room.
 *
 * Time is read from the clock, not counted in ticks: a tab the browser slows
 * down in the background still ends on time. The screen is kept awake while
 * it runs, and the end rings - unless the sound is off - and flashes.
 */
export function Timer() {
  const { t } = useI18n()
  const [mode, setMode] = useState<Mode>('timer')
  const [length, setLength] = useState(5 * 60)
  const [custom, setCustom] = useState('')
  const [customError, setCustomError] = useState(false)
  // Running: the moment it started and how much had passed before that.
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [banked, setBanked] = useState(0)
  const [now, setNow] = useState(() => performance.now())
  const [rang, setRang] = useState(false)
  const lastTick = useRef(-1)

  const running = startedAt !== null
  const elapsed = banked + (running ? (now - startedAt) / 1000 : 0)
  const left = Math.max(0, length - elapsed)
  const finished = mode === 'timer' && left <= 0 && (running || banked > 0)
  const shownSeconds = mode === 'timer' ? Math.ceil(left) : Math.floor(elapsed)

  useWakeLock(running)

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(performance.now()), 100)
    return () => window.clearInterval(id)
  }, [running])

  // The last five seconds tick; the end rings once.
  useEffect(() => {
    if (mode !== 'timer' || !running) return
    const whole = Math.ceil(left)
    if (whole <= 5 && whole > 0 && whole !== lastTick.current) {
      lastTick.current = whole
      play('tick')
    }
    if (left <= 0 && !rang) {
      setRang(true)
      setBanked(length)
      setStartedAt(null)
      play('alarm')
    }
  }, [left, length, mode, rang, running])

  function start() {
    if (mode === 'timer' && left <= 0) reset()
    setNow(performance.now())
    setStartedAt(performance.now())
    setRang(false)
  }

  function pause() {
    if (startedAt === null) return
    setBanked(elapsed)
    setStartedAt(null)
  }

  function reset() {
    setStartedAt(null)
    setBanked(0)
    setRang(false)
    lastTick.current = -1
  }

  function choose(seconds: number) {
    reset()
    setLength(seconds)
  }

  const progress = mode === 'timer' && length > 0 ? left / length : 1

  return (
    <ToolFrame title={t('tool.timer')}>
      <div className="timer stack stack-lg">
        <SegmentedControl
          label={t('tool.timer')}
          value={mode}
          onChange={(value: Mode) => {
            reset()
            setMode(value)
          }}
          options={[
            { value: 'timer', label: t('timer.timer') },
            { value: 'stopwatch', label: t('timer.stopwatch') },
          ]}
        />

        {mode === 'timer' ? (
          <div className="row row-wrap timer__presets">
            {PRESETS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={length === minutes * 60 ? 'timer__preset is-on' : 'timer__preset'}
                disabled={running}
                onClick={() => choose(minutes * 60)}
              >
                {t('timer.minutes', { n: minutes })}
              </button>
            ))}
            <form
              className="row timer__custom"
              onSubmit={(event) => {
                event.preventDefault()
                const seconds = parseClock(custom)
                if (!seconds || seconds > 3 * 3600) {
                  setCustomError(true)
                  return
                }
                setCustomError(false)
                choose(seconds)
              }}
            >
              <Input
                aria-label={t('timer.custom')}
                aria-invalid={customError || undefined}
                placeholder={t('timer.customPlaceholder')}
                value={custom}
                disabled={running}
                onChange={(event) => setCustom(event.target.value)}
              />
              <Button type="submit" disabled={running}>
                {t('timer.set')}
              </Button>
            </form>
          </div>
        ) : null}

        <div
          className={['timer__face', finished && 'is-done', running && 'is-running'].filter(Boolean).join(' ')}
          style={{ '--left': progress } as React.CSSProperties}
          role="timer"
          aria-live="off"
        >
          <span className="timer__digits">{formatClock(shownSeconds)}</span>
          {finished ? <span className="timer__done" role="status">{t('timer.done')}</span> : null}
          {mode === 'timer' ? <span className="timer__bar" aria-hidden="true" /> : null}
        </div>

        <div className="row row-wrap timer__actions">
          {running ? (
            <Button size="lg" icon="pause" onClick={pause}>
              {t('timer.pause')}
            </Button>
          ) : (
            <Button variant="primary" size="lg" icon="play" onClick={start}>
              {elapsed > 0 && !finished ? t('timer.resume') : t('timer.start')}
            </Button>
          )}
          <Button size="lg" variant="ghost" icon="replay" onClick={reset} disabled={!running && elapsed === 0}>
            {t('timer.reset')}
          </Button>
        </div>
      </div>
    </ToolFrame>
  )
}
