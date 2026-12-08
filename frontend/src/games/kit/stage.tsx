import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui'
import { Mascot } from '../../mascot/Mascot'
import type { Emotion } from '../../mascot/engine'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { teamColor } from '../../tools/kit/Scoreboard'
import { formatClock } from '../../tools/logic'
import { Confetti } from './Confetti'

/* ------------------------------------------------------------- the host */

/**
 * The mascot hosting the game: it laughs at a right answer, is surprised by a
 * lucky bonus, and has its joy when a team wins. Each reaction passes back to
 * idle by itself; a win stays.
 */
export function useHost() {
  const [emotion, setEmotion] = useState<Emotion>('idle')
  const timer = useRef<number>()

  const react = useCallback((next: Emotion, ms = 1800) => {
    window.clearTimeout(timer.current)
    setEmotion(next)
    if (ms > 0) timer.current = window.setTimeout(() => setEmotion('idle'), ms)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])
  return { emotion, react }
}

export function Host({ emotion, size = 110 }: { emotion: Emotion; size?: number }) {
  return (
    <div className="game-host" aria-hidden="true">
      <Mascot emotion={emotion} size={size} />
    </div>
  )
}

/* ------------------------------------------------------------ the clock */

/**
 * Seconds left of `total`, counting while `running` - paused, it keeps its
 * place. A new `round` starts it full again. Ticks over the last five seconds
 * and calls `onEnd` once at zero.
 */
export function useCountdown(total: number, running: boolean, round = 0, onEnd?: () => void): number {
  const [left, setLeft] = useState(total)
  const leftRef = useRef(total)
  const lastRound = useRef(round)
  const end = useRef(onEnd)
  end.current = onEnd

  useEffect(() => {
    if (lastRound.current !== round) {
      lastRound.current = round
      leftRef.current = total
      setLeft(total)
    }
    if (!running || leftRef.current <= 0) return
    const deadline = Date.now() + leftRef.current * 1000
    const id = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      if (next === leftRef.current) return
      if (next > 0 && next <= 5) play('tick')
      leftRef.current = next
      setLeft(next)
      if (next === 0) {
        window.clearInterval(id)
        play('alarm')
        end.current?.()
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [running, round, total])

  return left
}

export function Clock({ left, total }: { left: number; total: number }) {
  const share = total > 0 ? left / total : 0
  return (
    <div
      className={['game-clock', left <= 5 && 'is-low'].filter(Boolean).join(' ')}
      style={{ '--share': share } as React.CSSProperties}
      role="timer"
      aria-live="off"
    >
      <span>{formatClock(left)}</span>
    </div>
  )
}

/* ------------------------------------------------------------ teams */

export interface GameTeam {
  name: string
  /** «Аты Т.» of the students in it, for the screen only. */
  members: string[]
}

/** One button per team: "this team got it". */
export function TeamButtons({
  teams,
  onPick,
  disabled,
  label,
}: {
  teams: GameTeam[]
  onPick: (index: number) => void
  disabled?: boolean
  label?: (team: GameTeam) => string
}) {
  return (
    <div className="team-buttons">
      {teams.map((team, index) => (
        <button
          key={index}
          type="button"
          className="team-buttons__btn"
          style={{ '--team': teamColor(index) } as React.CSSProperties}
          disabled={disabled}
          onClick={() => onPick(index)}
        >
          {label ? label(team) : team.name}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------- the end */

/** Who won, with paper in the air - or a draw. A game without teams gives
 *  its own title and says whether it went well. */
export function Finale({
  winners = [],
  teams = [],
  title: own,
  happy,
  detail,
  onAgain,
  onExit,
}: {
  winners?: number[]
  teams?: GameTeam[]
  title?: string
  happy?: boolean
  detail?: React.ReactNode
  onAgain?: () => void
  onExit: () => void
}) {
  const { t } = useI18n()
  const [fire, setFire] = useState(0)
  const glad = happy ?? winners.length > 0
  useEffect(() => {
    if (glad) {
      play('win')
      setFire(1)
    }
  }, [glad])

  const title =
    own ??
    (winners.length === 0
      ? t('games.end.over')
      : winners.length === 1
        ? t('games.end.winner', { name: teams[winners[0]]?.name ?? '' })
        : t('games.end.draw'))

  return (
    <div className="game-finale">
      <Confetti fire={fire} />
      <Host emotion={glad ? 'joy' : 'hello'} size={160} />
      <h2 className="game-finale__title">{title}</h2>
      {detail ? <div className="game-finale__detail">{detail}</div> : null}
      <div className="row row-wrap game-finale__actions">
        {onAgain ? (
          <Button variant="primary" size="lg" icon="replay" onClick={onAgain}>
            {t('games.again')}
          </Button>
        ) : null}
        <Button size="lg" onClick={onExit}>
          {t('games.toSetup')}
        </Button>
      </div>
    </div>
  )
}
