import { useRef, useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type { StringKey } from '../../lib/strings'
import { play } from '../../tools/kit/sound'
import { teamColor } from '../../tools/kit/Scoreboard'
import { Confetti } from '../kit/Confetti'
import { QuestionBoard } from '../kit/QuestionBoard'
import { Clock, Finale, Host, useCountdown, useHost } from '../kit/stage'
import { CASTLE_HP, leaders, rollBonus, type Bonus } from '../logic'
import { PhaserStage } from '../phaser/PhaserStage'
import { makeCastleScene, type CastleApi } from '../phaser/scenes'
import type { PlayProps } from './types'

const makeScene = (P: typeof Phaser) => makeCastleScene(P, CASTLE_HP)

const BONUS_LABEL: Record<Bonus, StringKey | null> = {
  none: null,
  double: 'castle.bonus.double',
  fire: 'castle.bonus.fire',
  storm: 'castle.bonus.storm',
}

/**
 * «Қамал»: two castles, a knight for every student of the team. A right
 * answer sends that student's knight at the other castle. Now and then a hit
 * comes with a bonus - double damage, a fire sword, a storm - drawn at random
 * with the same chances for both teams: nothing can be bought or saved up.
 * A castle that falls loses; when time or questions run out, the team that
 * dealt more damage wins.
 */
export function Castle({ content, teams, settings, onExit }: PlayProps<'castle'>) {
  const { t } = useI18n()
  const questions = content.questions
  const pair = teams.slice(0, 2)
  const scene = useRef<CastleApi | null>(null)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [struck, setStruck] = useState<number[]>([])
  const [hp, setHp] = useState([CASTLE_HP, CASTLE_HP])
  const [dealt, setDealt] = useState([0, 0])
  const [finished, setFinished] = useState<number[] | null>(null)
  const [fire, setFire] = useState(0)
  const host = useHost()
  const timed = settings.minutes > 0
  const left = useCountdown(settings.minutes * 60, timed && finished === null, 0, () => end(dealt))

  function attach(api: CastleApi) {
    scene.current = api
    api.setTeams([
      { name: pair[0]?.name ?? '', color: teamColor(0), knights: pair[0]?.members ?? [] },
      { name: pair[1]?.name ?? '', color: teamColor(1), knights: pair[1]?.members ?? [] },
    ])
  }

  function end(score: number[]) {
    setFinished(leaders(score))
  }

  function strike(team: 0 | 1, knight: number) {
    const enemy = 1 - team
    const { bonus, damage } = rollBonus()
    const after = Math.max(0, hp[enemy] - damage)
    const nextHp = hp.map((h, i) => (i === enemy ? after : h))
    const nextDealt = dealt.map((d, i) => (i === team ? d + damage : d))
    setHp(nextHp)
    setDealt(nextDealt)
    setStruck([...struck, team])
    setRevealed(true)
    const label = BONUS_LABEL[bonus]
    scene.current?.attack(team, knight % 12, damage, after, label ? t(label) : '', bonus)
    play('success')
    if (bonus !== 'none') {
      host.react('surprise', 2200)
      window.setTimeout(() => play('chime'), 700)
    } else {
      host.react('laugh')
    }
    if (after <= 0) {
      window.setTimeout(() => {
        scene.current?.fall(enemy as 0 | 1)
        setFire((n) => n + 1)
        play('win')
        host.react('joy', 0)
      }, 1300)
      window.setTimeout(() => setFinished([team]), 4200)
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      end(dealt)
      return
    }
    setIndex(index + 1)
    setRevealed(false)
    setStruck([])
  }

  function again() {
    setIndex(0)
    setRevealed(false)
    setStruck([])
    setHp([CASTLE_HP, CASTLE_HP])
    setDealt([0, 0])
    setFinished(null)
  }

  if (finished) {
    return (
      <Finale
        winners={finished}
        teams={pair}
        detail={
          <p className="game__hint-line">
            {pair.map((team, i) => `${team.name}: ${dealt[i]}`).join(' · ')}
          </p>
        }
        onAgain={again}
        onExit={onExit}
      />
    )
  }

  const falling = hp.some((h) => h <= 0)

  return (
    <div className="game game--castle">
      <Confetti fire={fire} />
      <div className="stage-wrap">
        <PhaserStage<CastleApi> make={makeScene} onReady={attach} />
        {timed ? (
          <div className="stage-wrap__clock">
            <Clock left={left} total={settings.minutes * 60} />
          </div>
        ) : null}
        <div className="stage-wrap__host">
          <Host emotion={host.emotion} />
        </div>
      </div>
      {!falling ? (
        <>
          <QuestionBoard
            question={questions[index]}
            number={t('games.questionOf', { n: index + 1, total: questions.length })}
            reveal={revealed}
          />
          <div className="castle__actions">
            <div className="castle__bar">
              <p className="game__ask">{t('castle.who')}</p>
              <div className="row row-wrap">
                {!revealed ? (
                  <Button variant="ghost" icon="eye" onClick={() => setRevealed(true)}>
                    {t('games.showAnswer')}
                  </Button>
                ) : null}
                <Button variant="primary" iconAfter="arrowRight" onClick={next}>
                  {index + 1 >= questions.length ? t('games.finish') : t('games.next')}
                </Button>
              </div>
            </div>
            <div className="castle__teams">
              {pair.map((team, ti) => (
                <div key={ti} className="castle__team" style={{ '--team': teamColor(ti) } as React.CSSProperties}>
                  <strong>{team.name}</strong>
                  <div className="castle__knights">
                    {(team.members.length ? team.members : [t('castle.attack')]).map((name, ki) => (
                      <button
                        key={ki}
                        type="button"
                        className="castle__knight"
                        disabled={struck.includes(ti)}
                        onClick={() => strike(ti as 0 | 1, ki)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
