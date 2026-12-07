import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { cryptoRng, easeOutQuart, randomInt, segmentAt, wheelTarget } from '../logic'
import { play } from './sound'
import { teamColor } from './Scoreboard'

export interface WheelHandle {
  spin: () => void
}

const R = 200
const SPIN_MS = 4800

function reduced(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function short(label: string, count: number): string {
  const max = count > 24 ? 10 : count > 12 ? 14 : 18
  return label.length > max ? `${label.slice(0, max - 1)}…` : label
}

/**
 * The wheel: segments in the team colours, a pointer at the top, a tick at
 * every segment passing. Where it stops is chosen first (fairly, from crypto)
 * and the turning is drawn to land there; the drawing does not decide.
 */
export const WheelSpinner = forwardRef<
  WheelHandle,
  { items: string[]; onSpinStart?: () => void; onResult: (index: number) => void; label: string }
>(function WheelSpinner({ items, onSpinStart, onResult, label }, ref) {
  const [angle, setAngle] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const frame = useRef(0)
  const angleRef = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  function spin() {
    if (spinning || items.length < 2) return
    const count = items.length
    const index = randomInt(count, cryptoRng)
    const start = angleRef.current
    const fast = reduced()
    const target = wheelTarget(start, index, count, fast ? 1 : 6, cryptoRng())
    const duration = fast ? 900 : SPIN_MS
    const began = performance.now()
    let lastSegment = segmentAt(start, count)
    setSpinning(true)
    onSpinStart?.()
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / duration)
      const current = start + (target - start) * easeOutQuart(progress)
      angleRef.current = current
      setAngle(current)
      const segment = segmentAt(current, count)
      if (segment !== lastSegment) {
        lastSegment = segment
        play('tick')
      }
      if (progress < 1) {
        frame.current = requestAnimationFrame(step)
      } else {
        setSpinning(false)
        play('success')
        onResult(index)
      }
    }
    frame.current = requestAnimationFrame(step)
  }

  useImperativeHandle(ref, () => ({ spin }))

  const count = Math.max(1, items.length)
  const slice = 360 / count
  const font = count > 24 ? 11 : count > 12 ? 14 : count > 6 ? 17 : 20

  return (
    <div className="wheel">
      <svg viewBox={`${-R - 12} ${-R - 30} ${2 * R + 24} ${2 * R + 42}`} role="img" aria-label={label}>
        <g transform={`rotate(${angle})`}>
          {items.map((item, i) => {
            const a0 = ((i * slice - 90) * Math.PI) / 180
            const a1 = (((i + 1) * slice - 90) * Math.PI) / 180
            const large = slice > 180 ? 1 : 0
            const d =
              count === 1
                ? `M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}Z`
                : `M0 0L${R * Math.cos(a0)} ${R * Math.sin(a0)}A${R} ${R} 0 ${large} 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)}Z`
            const mid = i * slice + slice / 2
            return (
              <g key={i}>
                <path d={d} fill={teamColor(i)} stroke="#fff" strokeWidth={2} />
                <text
                  transform={`rotate(${mid - 90}) translate(${R - 16} 0)`}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={font}
                  fontWeight={700}
                  fill="#fff"
                >
                  {short(item, count)}
                </text>
              </g>
            )
          })}
        </g>
        <circle r={30} fill="#14203A" stroke="#fff" strokeWidth={4} />
        <path d={`M-16 ${-R - 24}L16 ${-R - 24}L0 ${-R + 8}Z`} fill="#14203A" stroke="#fff" strokeWidth={3} strokeLinejoin="round" />
      </svg>
      <button type="button" className="wheel__hub" disabled={spinning || items.length < 2} onClick={spin} aria-label={label}>
        <span aria-hidden="true">↻</span>
      </button>
    </div>
  )
})
