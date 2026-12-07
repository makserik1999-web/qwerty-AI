import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../components/ui'
import { Mascot } from './Mascot'
import { MascotContext, type Shown } from './context'

const LEAVE_MS = 280

/**
 * The one mascot in the corner of the signed-in app, showing what
 * MascotProvider decided. Bottom right, where pages keep the least; while a
 * toast is up it stands above it (mascot.css).
 *
 * It fades out before it goes, and then it is gone from the page - not
 * hidden - so nothing keeps drawing it.
 */
export function MascotDock() {
  const state = useContext(MascotContext)
  const navigate = useNavigate()
  const current = state?.current ?? null
  const resting = state?.resting ?? false
  const [shown, setShown] = useState<Shown | null>(current)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (current) {
      setShown(current)
      setLeaving(false)
      return
    }
    setLeaving(true)
    const timer = window.setTimeout(() => {
      setShown(null)
      setLeaving(false)
    }, LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [current])

  if (!shown) return null
  const bubble = shown.bubble
  return (
    <div className={['mascot-dock', leaving && 'is-leaving', resting && 'is-resting'].filter(Boolean).join(' ')}>
      <Mascot emotion={shown.emotion} size={104} />
      {bubble ? (
        <div className="mascot-dock__bubble" role="status" aria-live="polite">
          <span>{bubble.text}</span>
          {bubble.action ? (
            <Button variant="primary" size="sm" onClick={() => navigate(bubble.action!.to)}>
              {bubble.action.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
