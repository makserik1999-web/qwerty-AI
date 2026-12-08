import { useRef, useState } from 'react'
import { Button, Modal } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { Scoreboard, teamColor, type Team } from '../../tools/kit/Scoreboard'
import { DrawingCanvas, type DrawingHandle } from '../kit/DrawingCanvas'
import { Clock, Finale, Host, useCountdown, useHost } from '../kit/stage'
import { deck, leaders, nextTurn } from '../logic'
import type { PlayProps } from './types'

type Phase = 'ready' | 'play' | 'end'

/**
 * «Сурет сал, тап»: a student draws a term on the board, their team guesses
 * it before the time is up. The word is shown only on purpose - a button,
 * then a second "only the one drawing looks" - and hidden again before the
 * clock starts, because everybody faces the same screen.
 */
export function Pictionary({ content, teams: given, settings, onExit }: PlayProps<'pictionary'>) {
  const { t } = useI18n()
  const words = content.words
  const [order, setOrder] = useState(() => deck(words.length))
  const [pos, setPos] = useState(0)
  const [turn, setTurn] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [round, setRound] = useState(0)
  const [asking, setAsking] = useState(false)
  const [peek, setPeek] = useState(false)
  const [guessed, setGuessed] = useState<boolean | null>(null)
  const [teams, setTeams] = useState<Team[]>(() => given.map((g) => ({ name: g.name, points: 0 })))
  const board = useRef<DrawingHandle>(null)
  const host = useHost()
  const left = useCountdown(settings.seconds, phase === 'play', round, () => finish(false))
  const over = pos >= order.length
  const word = words[order[Math.min(pos, order.length - 1)]]

  function begin() {
    setPeek(false)
    setGuessed(null)
    board.current?.clear()
    setPhase('play')
    setRound(round + 1)
    play('chime')
  }

  function finish(got: boolean) {
    setGuessed(got)
    setPhase('end')
    setPeek(false)
    if (got) {
      setTeams((now) => now.map((tm, i) => (i === turn ? { ...tm, points: tm.points + 1 } : tm)))
      play('success')
      host.react('joy')
    } else {
      host.react('surprise')
    }
  }

  function nextTeam() {
    setPos(pos + 1)
    setTurn(nextTurn(turn, teams.length))
    setPhase('ready')
    board.current?.clear()
  }

  function again() {
    setOrder(deck(words.length))
    setPos(0)
    setTurn(0)
    setPhase('ready')
    setTeams(teams.map((tm) => ({ ...tm, points: 0 })))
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

  const team = teams[turn]

  return (
    <div className="game game--pictionary" style={{ '--team': teamColor(turn) } as React.CSSProperties}>
      <div className="game__top">
        <p className="game__ask">
          <span className="game__turn">{t('games.turn', { name: team.name })}</span>
          <span className="caption">{t('games.cardsLeft', { n: order.length - pos })}</span>
        </p>
        {phase === 'play' ? <Clock left={left} total={settings.seconds} /> : null}
        <Host emotion={host.emotion} />
      </div>

      {phase === 'ready' ? (
        <div className="game__stage-note">
          <p className="game__big">{t('pictionary.ready', { name: team.name })}</p>
          <p className="game__hint-line">{t('pictionary.readyHint')}</p>
          {peek ? (
            <>
              <p className="pictionary__word">{word}</p>
              <Button variant="primary" size="lg" icon="play" onClick={begin}>
                {t('pictionary.hideAndStart')}
              </Button>
            </>
          ) : (
            <Button variant="primary" size="lg" icon="eye" onClick={() => setAsking(true)}>
              {t('pictionary.showWord')}
            </Button>
          )}
        </div>
      ) : phase === 'end' ? (
        <div className="game__stage-note">
          <p className="game__big">{guessed ? t('pictionary.guessed') : t('games.timeUp')}</p>
          <p className="game__hint-line">{t('pictionary.wordWas', { word })}</p>
          <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={nextTeam}>
            {t('games.nextTeam')}
          </Button>
        </div>
      ) : null}

      <div className={['pictionary__board', phase !== 'play' && 'is-resting'].filter(Boolean).join(' ')}>
        <DrawingCanvas ref={board} />
        {phase === 'play' && peek ? (
          <div className="pictionary__peek">
            <p className="pictionary__word">{word}</p>
            <Button onClick={() => setPeek(false)}>{t('games.hideCard')}</Button>
          </div>
        ) : null}
      </div>

      {phase === 'play' ? (
        <div className="game__actions">
          <Button variant="primary" size="lg" icon="check" onClick={() => finish(true)}>
            {t('pictionary.got')}
          </Button>
          <Button size="lg" variant="ghost" icon="eye" onClick={() => setAsking(true)}>
            {t('pictionary.again')}
          </Button>
          <Button size="lg" onClick={() => finish(false)}>
            {t('pictionary.giveUp')}
          </Button>
        </div>
      ) : null}

      <Scoreboard teams={teams} onChange={setTeams} steps={[1]} highlight={turn} />

      <Modal
        open={asking}
        title={t('pictionary.confirmTitle')}
        description={t('pictionary.confirmBody')}
        onClose={() => setAsking(false)}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button onClick={() => setAsking(false)}>{t('common.cancel')}</Button>
            <Button
              variant="primary"
              onClick={() => {
                setAsking(false)
                setPeek(true)
              }}
            >
              {t('pictionary.showWord')}
            </Button>
          </>
        }
      />
    </div>
  )
}
