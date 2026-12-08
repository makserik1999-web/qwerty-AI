import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Icon } from '../../components/ui'
import { useI18n } from '../../lib/i18n'

const COLORS = ['#14203A', '#197BE6', '#E2564D', '#1FA67A', '#F2B84B', '#8B7CF6']
const SIZES = [4, 10, 22]

interface Stroke {
  color: string
  size: number
  erase: boolean
  /** x, y in 0..1 of the canvas; pressure 0..1. */
  points: [number, number, number][]
}

export interface DrawingHandle {
  clear: () => void
}

/**
 * Drawing on the board: a mouse, a finger or a stylus - Pointer Events treat
 * them alike, and a stylus's pressure makes the line thicker. Strokes are kept
 * in fractions of the canvas, so a resize or full screen redraws them at the
 * new size rather than losing them.
 */
export const DrawingCanvas = forwardRef<DrawingHandle>(function DrawingCanvas(_props, ref) {
  const { t } = useI18n()
  const canvas = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Stroke[]>([])
  const drawing = useRef<Stroke | null>(null)
  const [color, setColor] = useState(COLORS[0])
  const [size, setSize] = useState(SIZES[1])
  const [erase, setErase] = useState(false)
  const [, redrawn] = useState(0)

  const paint = useCallback((context: CanvasRenderingContext2D, stroke: Stroke, from = 1) => {
    const { width, height } = context.canvas
    context.save()
    context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over'
    context.strokeStyle = stroke.color
    context.lineCap = 'round'
    context.lineJoin = 'round'
    const base = (stroke.size / 1000) * width * (stroke.erase ? 2.5 : 1)
    const pts = stroke.points
    if (pts.length === 1) {
      const [x, y, p] = pts[0]
      context.fillStyle = stroke.color
      context.beginPath()
      context.arc(x * width, y * height, (base * (0.5 + p)) / 2, 0, Math.PI * 2)
      context.fill()
    }
    for (let i = Math.max(1, from); i < pts.length; i++) {
      const [x0, y0] = pts[i - 1]
      const [x1, y1, p] = pts[i]
      context.lineWidth = base * (0.5 + p)
      context.beginPath()
      context.moveTo(x0 * width, y0 * height)
      context.lineTo(x1 * width, y1 * height)
      context.stroke()
    }
    context.restore()
  }, [])

  const redraw = useCallback(() => {
    const node = canvas.current
    const context = node?.getContext('2d')
    if (!node || !context) return
    context.clearRect(0, 0, node.width, node.height)
    for (const stroke of strokes.current) paint(context, stroke)
  }, [paint])

  // The canvas follows its box, at the screen's own pixel density.
  useEffect(() => {
    const node = canvas.current
    if (!node) return
    const fit = () => {
      const ratio = window.devicePixelRatio || 1
      const width = Math.round(node.clientWidth * ratio)
      const height = Math.round(node.clientHeight * ratio)
      if (node.width !== width || node.height !== height) {
        node.width = width
        node.height = height
        redraw()
      }
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(node)
    return () => observer.disconnect()
  }, [redraw])

  useImperativeHandle(ref, () => ({
    clear() {
      strokes.current = []
      redraw()
      redrawn((n) => n + 1)
    },
  }))

  function at(event: React.PointerEvent<HTMLCanvasElement>): [number, number, number] {
    const box = event.currentTarget.getBoundingClientRect()
    // A mouse reports 0 pressure between buttons and 0.5 while pressed.
    const pressure = event.pointerType === 'pen' ? event.pressure : 0.5
    return [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, pressure]
  }

  function down(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = { color, size, erase, points: [at(event)] }
    const context = event.currentTarget.getContext('2d')
    if (context) paint(context, drawing.current)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    const stroke = drawing.current
    if (!stroke) return
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent]
    const box = event.currentTarget.getBoundingClientRect()
    const from = stroke.points.length
    for (const e of events) {
      const pressure = e.pointerType === 'pen' ? e.pressure : 0.5
      stroke.points.push([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, pressure])
    }
    const context = event.currentTarget.getContext('2d')
    if (context) paint(context, stroke, from)
  }

  function up() {
    if (drawing.current) strokes.current.push(drawing.current)
    drawing.current = null
    redrawn((n) => n + 1)
  }

  function undo() {
    strokes.current.pop()
    redraw()
    redrawn((n) => n + 1)
  }

  return (
    <div className="drawing">
      <canvas
        ref={canvas}
        className="drawing__canvas"
        aria-label={t('draw.canvas')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div className="drawing__tools" role="toolbar" aria-label={t('draw.tools')}>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={['drawing__color', !erase && c === color && 'is-on'].filter(Boolean).join(' ')}
            style={{ background: c }}
            aria-label={t('draw.color')}
            aria-pressed={!erase && c === color}
            onClick={() => {
              setColor(c)
              setErase(false)
            }}
          />
        ))}
        <span className="drawing__sep" />
        {SIZES.map((s) => (
          <button
            key={s}
            type="button"
            className={['drawing__size', s === size && 'is-on'].filter(Boolean).join(' ')}
            aria-label={t('draw.size', { n: s })}
            aria-pressed={s === size}
            onClick={() => setSize(s)}
          >
            <span style={{ width: s + 4, height: s + 4 }} />
          </button>
        ))}
        <span className="drawing__sep" />
        <button
          type="button"
          className={['drawing__tool', erase && 'is-on'].filter(Boolean).join(' ')}
          aria-pressed={erase}
          aria-label={t('draw.eraser')}
          title={t('draw.eraser')}
          onClick={() => setErase(!erase)}
        >
          <Icon name="eraser" size={22} />
        </button>
        <button type="button" className="drawing__tool" aria-label={t('draw.undo')} title={t('draw.undo')} onClick={undo} disabled={!strokes.current.length}>
          <Icon name="undo" size={22} />
        </button>
        <button
          type="button"
          className="drawing__tool"
          aria-label={t('draw.clear')}
          title={t('draw.clear')}
          onClick={() => {
            strokes.current = []
            redraw()
            redrawn((n) => n + 1)
          }}
        >
          <Icon name="trash" size={22} />
        </button>
      </div>
    </div>
  )
})
