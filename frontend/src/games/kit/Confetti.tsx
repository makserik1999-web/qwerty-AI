import { useEffect, useRef } from 'react'

const COLORS = ['#197BE6', '#8B7CF6', '#F2B84B', '#4DB6F2', '#A99BFA', '#1FA67A', '#E2564D']

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  angle: number
  size: number
  color: string
}

/**
 * A burst of paper over the whole game: a win, a right answer at the top of
 * the ladder. Bump `fire` to throw one. Drawn on its own canvas and stopped
 * when the pieces are gone; nothing at all for those who asked for less motion.
 */
export function Confetti({ fire }: { fire: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!fire) return
    const node = canvas.current
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const context = node.getContext('2d')
    if (!context) return
    const ratio = window.devicePixelRatio || 1
    const width = node.clientWidth
    const height = node.clientHeight
    node.width = width * ratio
    node.height = height * ratio
    context.scale(ratio, ratio)

    const pieces: Piece[] = Array.from({ length: 160 }, () => ({
      x: width / 2 + (Math.random() - 0.5) * width * 0.3,
      y: height * 0.35,
      vx: (Math.random() - 0.5) * 16,
      vy: -8 - Math.random() * 12,
      spin: (Math.random() - 0.5) * 0.4,
      angle: Math.random() * Math.PI,
      size: 6 + Math.random() * 8,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }))

    let frame = 0
    const step = () => {
      context.clearRect(0, 0, width, height)
      let alive = 0
      for (const p of pieces) {
        p.vy += 0.35
        p.vx *= 0.99
        p.x += p.vx
        p.y += p.vy
        p.angle += p.spin
        if (p.y > height + 20) continue
        alive++
        context.save()
        context.translate(p.x, p.y)
        context.rotate(p.angle)
        context.fillStyle = p.color
        context.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
        context.restore()
      }
      if (alive) frame = requestAnimationFrame(step)
      else context.clearRect(0, 0, width, height)
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.clearRect(0, 0, node.width, node.height)
    }
  }, [fire])

  return <canvas ref={canvas} className="confetti" aria-hidden="true" />
}
