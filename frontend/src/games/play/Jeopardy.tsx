import { useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { Scoreboard, teamColor, type Team } from '../../tools/kit/Scoreboard'
import { Clock, Finale, Host, useCountdown, useHost } from '../kit/stage'
import { leaders, nextTurn } from '../logic'
import type { PlayProps } from './types'

const VALUES = [100, 200, 300, 400, 500]

/**
 * «Өз ойыным»: topics across, 100 to 500 down. The team whose turn it is
 * picks a cell; the clue fills the board; the teacher shows the answer and
 * gives the points to whichever team had it - the turn passes either way.
 * Played cells go dark.
 */
export function Jeopardy({ content, teams: given, settings, onExit }: PlayProps<'jeopardy'>) {
  const { t } = useI18n()
  const categories = content.categories
  const [played, setPlayed] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<{ c: number; r: number } | null>(null)
  const [answer, setAnswer] = useState(false)
  const [turn, setTurn] = useState(0)
  const [teams, setTeams] = useState<Team[]>(() => given.map((g) => ({ name: g.name, points: 0 })))
  const [round, setRound] = useState(0)
  const host = useHost()
  const left = useCountdown(settings.seconds, open !== null && !answer, round, () => setAnswer(true))
  const total = categories.length * VALUES.length
  const over = played.size >= total && open === null

  function pick(c: number, r: number) {
    setOpen({ c, r })
    setAnswer(false)
    setRound(round + 1)
    play('flip')
  }

  function close(winner: number | null) {
    if (!open) return
    const value = VALUES[open.r]
    if (winner !== null) {
      setTeams(teams.map((tm, i) => (i === winner ? { ...tm, points: tm.points + value } : tm)))
      play('success')
      host.react('laugh')
    } else {
      play('click')
    }
    setPlayed(new Set(played).add(`${open.c}-${open.r}`))
    setOpen(null)
    setTurn(nextTurn(turn, teams.length))
  }

  function again() {
    setPlayed(new Set())
    setTeams(teams.map((tm) => ({ ...tm, points: 0 })))
    setTurn(0)
  }

  if (over) {
    return (
      <Finale
        winners={leaders(teams.map((tm) => tm.points))}
        teams={given}
        detail={<Scoreboard teams={teams} editable={false} />}
        onAgain={again}
        onExit={onExit}
      />
    )
  }

  if (open) {
    const clue = categories[open.c].clues[open.r]
    return (
      <div className="game game--jeopardy">
        <div className="game__top">
          <p className="jeopardy__clue-head">
            {categories[open.c].name} · {VALUES[open.r]}
          </p>
          <Clock left={left} total={settings.seconds} />
          <Host emotion={host.emotion} />
        </div>
        <div className="jeopardy__clue">
          <p className="jeopardy__clue-text">{clue.q}</p>
          {answer ? <p className="jeopardy__answer">{clue.a}</p> : null}
        </div>
        <div className="game__actions">
          {!answer ? (
            <Button variant="primary" size="lg" icon="eye" onClick={() => setAnswer(true)}>
              {t('games.showAnswer')}
            </Button>
          ) : (
            <>
              <p className="game__ask">{t('games.whoRight')}</p>
              <div className="team-buttons">
                {teams.map((team, i) => (
                  <button
                    key={i}
                    type="button"
                    className="team-buttons__btn"
                    style={{ '--team': teamColor(i) } as React.CSSProperties}
                    onClick={() => close(i)}
                  >
                    {team.name} +{VALUES[open.r]}
                  </button>
                ))}
              </div>
              <Button size="lg" variant="ghost" onClick={() => close(null)}>
                {t('games.nobody')}
              </Button>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="game game--jeopardy">
      <div className="game__top">
        <p className="game__ask" style={{ '--team': teamColor(turn) } as React.CSSProperties}>
          <span className="game__turn">{t('games.turn', { name: teams[turn]?.name ?? '' })}</span>
        </p>
        <Host emotion={host.emotion} />
      </div>
      <div className="jeopardy__board" style={{ '--cols': categories.length } as React.CSSProperties}>
        {categories.map((category, c) => (
          <div key={c} className="jeopardy__column">
            <div className="jeopardy__topic">{category.name}</div>
            {VALUES.map((value, r) => {
              const done = played.has(`${c}-${r}`)
              return (
                <button
                  key={r}
                  type="button"
                  className="jeopardy__cell"
                  disabled={done}
                  aria-label={`${category.name}, ${value}`}
                  onClick={() => pick(c, r)}
                >
                  {done ? '' : value}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <Scoreboard teams={teams} onChange={setTeams} steps={[100]} highlight={turn} />
    </div>
  )
}
