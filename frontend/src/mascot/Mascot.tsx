import { useContext, useEffect, useRef } from 'react'
import { MascotEngine, VIEWBOX, type Emotion } from './engine'
import { MascotContext } from './context'

interface MascotProps {
  emotion?: Emotion
  /** Width in pixels; the height follows the drawing. */
  size?: number
  className?: string
}

/**
 * The animated mascot, wherever a page wants one.
 *
 * Draws nothing when the teacher turned the mascot off in Settings. It is
 * decorative - whatever it reacts to is also said in words on the page - so
 * screen readers skip it.
 */
export function Mascot(props: MascotProps) {
  const enabled = useContext(MascotContext)?.enabled ?? true
  return enabled ? <MascotDrawing {...props} /> : null
}

function MascotDrawing({ emotion = 'idle', size = 120, className }: MascotProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const engineRef = useRef<MascotEngine | null>(null)
  // The engine starts in whatever emotion is current when it is made, and is
  // made once: re-creating it would restart every spring.
  const latest = useRef(emotion)
  latest.current = emotion

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const engine = new MascotEngine(svg, latest.current)
    engineRef.current = engine
    return () => {
      engine.destroy()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    engineRef.current?.set(emotion)
  }, [emotion])

  return (
    <svg
      ref={svgRef}
      className={className ? `mascot ${className}` : 'mascot'}
      viewBox={`${VIEWBOX.x} ${VIEWBOX.y} ${VIEWBOX.w} ${VIEWBOX.h}`}
      width={size}
      height={Math.round((size * VIEWBOX.h) / VIEWBOX.w)}
      data-emotion={emotion}
      aria-hidden="true"
      focusable="false"
    />
  )
}
