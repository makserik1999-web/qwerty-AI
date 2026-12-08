import { useRef, useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { teamColor } from '../../tools/kit/Scoreboard'
import { Confetti } from '../kit/Confetti'
import { QuestionBoard } from '../kit/QuestionBoard'
import { Clock, Finale, Host, TeamButtons, useCountdown, useHost } from '../kit/stage'
import { pull, TUG_STEPS, tugWinner } from '../logic'
import { PhaserStage } from '../phaser/PhaserStage'
import { makeTugScene, type TugApi } from '../phaser/scenes'
import type { PlayProps } from './types'

const makeScene = (P: typeof Phaser) => makeTugScene(P, TUG_STEPS)

/**
 * «Арқан тарту»: two teams, one question at a time. The team that answers it
 * right first pulls the rope a step its way; the flag reaching a team's line
 * wins. If the questions run out first, the side the flag is on wins.
 */
export function Tug({ content, teams, settings, onExit }: PlayProps<'tug'>) {
  const { t } = useI18n()
  const questions = content.questions
  const scene = useRef<TugApi | null>(null)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [position, setPosition] = useState(0)
  const [winner, setWinner] = useState<0 | 1 | null>(null)
  const [finished, setFinished] = useState(false)
  const [fire, setFire] = useState(0)
  const host = useHost()
  const left = useCountdown(settings.seconds, !revealed && winner === null, index, () => setRevealed(true))
  const pair = teams.slice(0, 2)

  function attach(api: TugApi) {
    scene.current = api
    api.setTeams([pair[0]?.name ?? '', pair[1]?.name ?? ''], [teamColor(0), teamColor(1)])
    api.setPosition(position, null)
  }

  function point(team: 0 | 1) {
    const next = pull(position, team)
    setPosition(next)
    setRevealed(true)
    scene.current?.setPosition(next, team)
    play('success')
    host.react('laugh')
    const won = tugWinner(next)
    if (won !== null) {
      setWinner(won)
      scene.current?.cheer(won)
      setFire((n) => n + 1)
      play('win')
      host.react('joy', 0)
      window.setTimeout(() => setFinished(true), 3200)
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      const side = position < 0 ? 0 : position > 0 ? 1 : null
      if (side !== null) scene.current?.cheer(side)
      setWinner(side)
      setFinished(true)
      return
    }
    setIndex(index + 1)
    setRevealed(false)
  }

  function again() {
    setIndex(0)
    setRevealed(false)
    setPosition(0)
    setWinner(null)
    setFinished(false)
  }

  if (finished) {
    return (
      <Finale
        winners={winner === null ? [] : [winner]}
        teams={pair}
        title={winner === null ? t('games.end.draw') : undefined}
        happy={winner !== null}
        onAgain={again}
        onExit={onExit}
      />
    )
  }

  return (
    <div className="game game--tug">
      <Confetti fire={fire} />
      <div className="stage-wrap">
        <PhaserStage<TugApi> make={makeScene} onReady={attach} />
        <div className="stage-wrap__clock">
          <Clock left={left} total={settings.seconds} />
        </div>
        <div className="stage-wrap__host">
          <Host emotion={host.emotion} />
        </div>
      </div>
      {winner === null ? (
        <>
          <QuestionBoard
            question={questions[index]}
            number={t('games.questionOf', { n: index + 1, total: questions.length })}
            reveal={revealed}
          />
          <div className="game__actions">
            <p className="game__ask">{t('tug.whoFirst')}</p>
            <TeamButtons teams={pair} onPick={(i) => point(i as 0 | 1)} disabled={revealed} />
            {!revealed ? (
              <Button size="lg" variant="ghost" icon="eye" onClick={() => setRevealed(true)}>
                {t('games.showAnswer')}
              </Button>
            ) : (
              <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={next}>
                {index + 1 >= questions.length ? t('games.finish') : t('games.next')}
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="game__big">{t('games.end.winner', { name: pair[winner]?.name ?? '' })}</p>
      )}
    </div>
  )
}
