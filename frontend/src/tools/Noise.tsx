import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from '../components/ui'
import { useI18n } from '../lib/i18n'
import type { StringKey } from '../lib/strings'
import { ToolFrame } from './kit/ToolFrame'
import { QUIET_WATCH, watchLoud } from './logic'
import { usePersistent, useWakeLock } from './kit/screen'

type Failure = 'denied' | 'missing' | 'insecure' | 'other'

const FAILURES: Record<Failure, StringKey> = {
  denied: 'noise.denied',
  missing: 'noise.missing',
  insecure: 'noise.insecure',
  other: 'noise.failed',
}

/** Loudness 0..100 from a frame of samples: -60 dBFS is silence, -10 is a roar. */
function loudness(samples: Float32Array): number {
  let sum = 0
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
  const rms = Math.sqrt(sum / samples.length)
  const db = 20 * Math.log10(Math.max(rms, 1e-6))
  return Math.max(0, Math.min(100, ((db + 60) / 50) * 100))
}

/**
 * Тыныштық: how loud the room is, on a bar that turns red past the line the
 * teacher sets.
 *
 * The sound is measured in this browser and nowhere else: it is not recorded,
 * not kept, not sent - the microphone's samples go into one number and are
 * dropped. The microphone is released when the meter stops or the page is left.
 */
export function Noise() {
  const { t } = useI18n()
  const [level, setLevel] = useState(0)
  const [limit, setLimit] = usePersistent('akron.noise.limit', 60)
  const [on, setOn] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [loudFor, setLoudFor] = useState(0)
  // The verdict, with some give at the line (see watchLoud); the bar itself
  // follows the level as it is.
  const [heard, setHeard] = useState(false)
  const stopRef = useRef<() => void>(() => undefined)
  // The interval reads the line as it is now, not as it was when started.
  const limitRef = useRef(limit)
  limitRef.current = limit

  useWakeLock(on)
  useEffect(() => () => stopRef.current(), [])

  async function start() {
    setFailure(null)
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setFailure('insecure')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      const context = new Ctor()
      const source = context.createMediaStreamSource(stream)
      const analyser = context.createAnalyser()
      analyser.fftSize = 2048
      source.connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      let smooth = 0
      let frame = 0
      let watch = QUIET_WATCH
      const loop = () => {
        analyser.getFloatTimeDomainData(samples)
        // Quick to rise, slow to fall: a shout shows at once, silence settles.
        const value = loudness(samples)
        smooth = value > smooth ? smooth + (value - smooth) * 0.5 : smooth + (value - smooth) * 0.08
        setLevel(smooth)
        frame = requestAnimationFrame(loop)
      }
      loop()
      const clock = window.setInterval(() => {
        const now = performance.now()
        watch = watchLoud(watch, smooth, limitRef.current, now)
        setHeard(watch.loud)
        setLoudFor(watch.loudAt === null ? 0 : Math.floor((now - watch.loudAt) / 1000))
      }, 100)
      stopRef.current = () => {
        cancelAnimationFrame(frame)
        window.clearInterval(clock)
        stream.getTracks().forEach((track) => track.stop())
        void context.close().catch(() => undefined)
        stopRef.current = () => undefined
      }
      setOn(true)
    } catch (error) {
      const name = (error as { name?: string }).name
      setFailure(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : name === 'NotFoundError' ? 'missing' : 'other')
    }
  }

  function stop() {
    stopRef.current()
    setOn(false)
    setLevel(0)
    setLoudFor(0)
    setHeard(false)
  }

  const loud = on && heard
  const over = on && level >= limit

  return (
    <ToolFrame title={t('tool.noise')}>
      <div className="noise stack stack-lg">
        <div className={['noise__state', loud ? 'is-loud' : on ? 'is-quiet' : ''].join(' ')} aria-live="polite">
          {on ? (loud ? t('noise.loud') : t('noise.quiet')) : t('noise.off')}
          {loud && loudFor > 0 ? <span className="noise__for">{t('noise.for', { n: loudFor })}</span> : null}
        </div>

        <div className="noise__meter" style={{ '--level': `${level}%`, '--limit': `${limit}%` } as React.CSSProperties}>
          <span className={over ? 'noise__fill is-loud' : level >= limit * 0.8 ? 'noise__fill is-near' : 'noise__fill'} />
          <span className="noise__limit" aria-hidden="true" />
        </div>

        <label className="noise__slider">
          <span>{t('noise.limit')}</span>
          <input
            type="range"
            min={20}
            max={95}
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
          />
        </label>

        <div className="row row-wrap">
          {on ? (
            <Button size="lg" icon="pause" onClick={stop}>
              {t('noise.stop')}
            </Button>
          ) : (
            <Button variant="primary" size="lg" icon="mic" onClick={() => void start()}>
              {t('noise.start')}
            </Button>
          )}
        </div>

        {failure ? <Alert tone="error">{t(FAILURES[failure])}</Alert> : null}
        <p className="caption">{t('noise.privacy')}</p>
      </div>
    </ToolFrame>
  )
}
