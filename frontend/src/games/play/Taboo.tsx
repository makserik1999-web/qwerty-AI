import { useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { Scoreboard, teamColor, type Team } from '../../tools/kit/Scoreboard'
import { Clock, Finale, Host, useCountdown, useHost } from '../kit/stage'
import { deck, leaders, nextTurn } from '../logic'
import type { PlayProps } from './types'

type Phase = 'ready' | 'play' | 'end'

/**
 * «Тыйым сөз»: one student explains the term on the card without its
 * forbidden words; their team guesses before the time runs out. The other
 * teams watch the card for a forbidden word. Cards come in a random order and
 * do not come back until the deck is through.
 */
export function Taboo({ content, teams: given, settings, onExit }: PlayProps<'taboo'>) {
  const { t } = useI18n()
  const cards = content.cards
  const [order, setOrder] = useState(() => deck(cards.length))
  const [pos, setPos] = useState(0)
  const [turn, setTurn] = useState(0)
  const [phase, setPhase] = useState<Phase>('ready')
  const [round, setRound] = useState(0)
  const [gained, setGained] = useState(0)
  const [visible, setVisible] = useState(true)
  const [teams, setTeams] = useState<Team[]>(() => given.map((g) => ({ name: g.name, points: 0 })))
  const host = useHost()
  const left = useCountdown(settings.seconds, phase === 'play', round, () => setPhase('end'))
  const over = pos >= order.length

  function start() {
    setPhase('play')
    setGained(0)
    setVisible(true)
    setRound(round + 1)
    play('chime')
  }

  function score(delta: number) {
    if (delta) {
      setTeams(teams.map((tm, i) => (i === turn ? { ...tm, points: tm.points + delta } : tm)))
      setGained(gained + delta)
    }
    if (delta > 0) {
      play('success')
      host.react('laugh')
    } else if (delta < 0) {
      play('fail')
      host.react('surprise')
    } else {
      play('flip')
    }
    setPos(pos + 1)
  }

  function nextTeam() {
    setTurn(nextTurn(turn, teams.length))
    setPhase('ready')
  }

  function again() {
    setOrder(deck(cards.length))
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

  const card = cards[order[pos]]
  const team = teams[turn]

  return (
    <div className="game game--taboo" style={{ '--team': teamColor(turn) } as React.CSSProperties}>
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
          <p className="game__big">{t('taboo.ready', { name: team.name })}</p>
          <p className="game__hint-line">{t('taboo.readyHint')}</p>
          <Button variant="primary" size="lg" icon="play" onClick={start}>
            {t('games.start')}
          </Button>
        </div>
      ) : phase === 'end' ? (
        <div className="game__stage-note">
          <p className="game__big">{t('games.timeUp')}</p>
          <p className="game__hint-line">{t('games.roundGained', { name: team.name, n: gained })}</p>
          <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={nextTeam}>
            {t('games.nextTeam')}
          </Button>
        </div>
      ) : (
        <>
          <div className={['taboo-card', !visible && 'is-hidden'].filter(Boolean).join(' ')}>
            {visible ? (
              <>
                <p className="taboo-card__term">{card.term}</p>
                <ul className="taboo-card__banned" aria-label={t('taboo.banned')}>
                  {card.banned.map((word) => (
                    <li key={word}>{word}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="taboo-card__cover">{t('taboo.hidden')}</p>
            )}
          </div>
          <div className="game__actions">
            <Button variant="primary" size="lg" icon="check" onClick={() => score(1)}>
              {t('taboo.got')}
            </Button>
            <Button size="lg" variant="danger" icon="ban" onClick={() => score(-1)}>
              {t('taboo.said')}
            </Button>
            <Button size="lg" iconAfter="arrowRight" onClick={() => score(0)}>
              {t('taboo.skip')}
            </Button>
            <Button size="lg" variant="ghost" icon={visible ? 'eyeOff' : 'eye'} onClick={() => setVisible(!visible)}>
              {visible ? t('games.hideCard') : t('games.showCard')}
            </Button>
          </div>
        </>
      )}

      <Scoreboard teams={teams} onChange={setTeams} steps={[1]} highlight={turn} />
    </div>
  )
}
