import { useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { Scoreboard, teamColor, type Team } from '../../tools/kit/Scoreboard'
import { QuestionBoard } from '../kit/QuestionBoard'
import { Clock, Finale, Host, useCountdown, useHost } from '../kit/stage'
import { leaders } from '../logic'
import type { PlayProps } from './types'

/**
 * «Жарыс»: a question on the board, the clock running, every team writes its
 * answer down. When the time is up - or the teacher calls it - the right
 * option lights up and the teacher marks the teams that had it.
 */
export function Race({ content, teams: given, settings, onExit }: PlayProps<'race'>) {
  const { t } = useI18n()
  const questions = content.questions
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [right, setRight] = useState<number[]>([])
  const [teams, setTeams] = useState<Team[]>(() => given.map((g) => ({ name: g.name, points: 0 })))
  const [over, setOver] = useState(false)
  const host = useHost()
  const left = useCountdown(settings.seconds, !revealed && !over, index, () => reveal())

  function reveal() {
    setRevealed(true)
    play('chime')
    host.react('surprise', 1200)
  }

  function toggle(team: number) {
    const had = right.includes(team)
    setRight(had ? right.filter((i) => i !== team) : [...right, team])
    setTeams(teams.map((tm, i) => (i === team ? { ...tm, points: tm.points + (had ? -1 : 1) } : tm)))
    if (!had) {
      play('success')
      host.react('laugh')
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      setOver(true)
      return
    }
    setIndex(index + 1)
    setRevealed(false)
    setRight([])
  }

  function again() {
    setIndex(0)
    setRevealed(false)
    setRight([])
    setTeams(teams.map((tm) => ({ ...tm, points: 0 })))
    setOver(false)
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

  return (
    <div className="game game--race">
      <div className="game__top">
        <Clock left={left} total={settings.seconds} />
        <Host emotion={host.emotion} />
      </div>
      <QuestionBoard
        question={questions[index]}
        number={t('games.questionOf', { n: index + 1, total: questions.length })}
        reveal={revealed}
      />
      <div className="game__actions">
        {!revealed ? (
          <Button variant="primary" size="lg" icon="eye" onClick={reveal}>
            {t('games.showAnswer')}
          </Button>
        ) : (
          <>
            <p className="game__ask">{t('games.whoRight')}</p>
            <div className="team-buttons">
              {given.map((team, i) => (
                <button
                  key={i}
                  type="button"
                  className={['team-buttons__btn', right.includes(i) && 'is-on'].filter(Boolean).join(' ')}
                  style={{ '--team': teamColor(i) } as React.CSSProperties}
                  aria-pressed={right.includes(i)}
                  onClick={() => toggle(i)}
                >
                  {team.name}
                </button>
              ))}
            </div>
            <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={next}>
              {index + 1 >= questions.length ? t('games.finish') : t('games.next')}
            </Button>
          </>
        )}
      </div>
      <Scoreboard teams={teams} onChange={setTeams} steps={[1]} />
    </div>
  )
}
