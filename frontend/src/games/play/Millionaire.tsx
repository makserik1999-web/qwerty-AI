import { useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { QuestionBoard } from '../kit/QuestionBoard'
import { Finale, Host, useHost } from '../kit/stage'
import { fiftyFifty, keptAfter, LADDER, SAFE_STEPS } from '../logic'
import type { PlayProps } from './types'

type Phase = 'pick' | 'locked' | 'right' | 'wrong'

const LETTERS = ['A', 'B', 'C', 'D']

/**
 * «Миллионер»: ten questions up the ladder, easiest first. Two lifelines,
 * once each: «50/50» takes two wrong options away, «Сыныптан сұрау» lets the
 * teacher put the class's hands up on the board. Steps 5 and 10 are kept
 * whatever happens after them.
 */
export function Millionaire({ content, onExit }: PlayProps<'millionaire'>) {
  const { t } = useI18n()
  const questions = content.questions
  const [step, setStep] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('pick')
  const [hidden, setHidden] = useState<number[]>([])
  const [used, setUsed] = useState({ fifty: false, ask: false })
  const [poll, setPoll] = useState<number[] | null>(null)
  const [result, setResult] = useState<{ prize: number; won: boolean; stopped?: boolean } | null>(null)
  const host = useHost()
  const question = questions[step]

  function lock() {
    if (selected === null) return
    setPhase('locked')
    play('tick')
    host.react('think', 0)
    window.setTimeout(() => {
      if (selected === question.correct) {
        setPhase('right')
        play('success')
        host.react('laugh')
      } else {
        setPhase('wrong')
        play('fail')
        host.react('sad', 0)
      }
    }, 1400)
  }

  function next() {
    if (phase === 'wrong') {
      setResult({ prize: keptAfter(step), won: false })
      return
    }
    if (step + 1 >= questions.length) {
      setResult({ prize: LADDER[LADDER.length - 1], won: true })
      return
    }
    setStep(step + 1)
    setSelected(null)
    setHidden([])
    setPoll(null)
    setPhase('pick')
    host.react('idle', 0)
  }

  function stop() {
    setResult({ prize: step > 0 ? LADDER[step - 1] : 0, won: false, stopped: true })
  }

  function takeFifty() {
    setHidden(fiftyFifty(4, question.correct))
    setUsed({ ...used, fifty: true })
    if (selected !== null && selected !== question.correct) setSelected(null)
    play('flip')
    host.react('surprise')
  }

  function again() {
    setStep(0)
    setSelected(null)
    setHidden([])
    setPoll(null)
    setUsed({ fifty: false, ask: false })
    setPhase('pick')
    setResult(null)
  }

  if (result) {
    return (
      <Finale
        title={result.won ? t('millionaire.won') : t('millionaire.result', { prize: result.prize.toLocaleString() })}
        happy={result.won || result.prize > 0}
        detail={result.stopped ? t('millionaire.stopped') : null}
        onAgain={again}
        onExit={onExit}
      />
    )
  }

  const total = Math.max(1, ...(poll ?? [0]))
  const pollSum = (poll ?? []).reduce((a, b) => a + b, 0)

  return (
    <div className="game game--millionaire">
      <div className="millionaire">
        <div className="millionaire__main stack">
          <div className="game__top">
            <div className="millionaire__lifelines">
              <Button size="lg" disabled={used.fifty || phase !== 'pick'} onClick={takeFifty}>
                50/50
              </Button>
              <Button
                size="lg"
                icon="users"
                disabled={used.ask || phase !== 'pick'}
                onClick={() => {
                  setUsed({ ...used, ask: true })
                  setPoll([0, 0, 0, 0])
                }}
              >
                {t('millionaire.askClass')}
              </Button>
            </div>
            <Host emotion={host.emotion} />
          </div>

          <QuestionBoard
            question={question}
            number={t('millionaire.step', { n: step + 1, prize: LADDER[step].toLocaleString() })}
            reveal={phase === 'right' || phase === 'wrong'}
            hidden={hidden}
            selected={selected}
            onSelect={phase === 'pick' ? setSelected : undefined}
          />

          {poll ? (
            <div className="millionaire__poll" aria-label={t('millionaire.askClass')}>
              {poll.map((votes, i) => (
                <div key={i} className={['millionaire__bar', hidden.includes(i) && 'is-gone'].filter(Boolean).join(' ')}>
                  <div className="millionaire__bar-track">
                    <div className="millionaire__bar-fill" style={{ height: `${(votes / total) * 100}%` }} />
                  </div>
                  <span className="millionaire__bar-votes">
                    {pollSum ? Math.round((votes / pollSum) * 100) : 0}%
                  </span>
                  <div className="millionaire__bar-buttons">
                    <button type="button" aria-label={t('millionaire.voteLess', { letter: LETTERS[i] })} disabled={votes === 0} onClick={() => setPoll(poll.map((v, j) => (j === i ? v - 1 : v)))}>
                      −
                    </button>
                    <strong>{LETTERS[i]}</strong>
                    <button type="button" aria-label={t('millionaire.voteMore', { letter: LETTERS[i] })} disabled={hidden.includes(i)} onClick={() => setPoll(poll.map((v, j) => (j === i ? v + 1 : v)))}>
                      +
                    </button>
                  </div>
                </div>
              ))}
              <p className="caption">{t('millionaire.pollHint')}</p>
            </div>
          ) : null}

          <div className="game__actions">
            {phase === 'pick' ? (
              <>
                <Button variant="primary" size="lg" disabled={selected === null} onClick={lock}>
                  {t('millionaire.lock')}
                </Button>
                <Button size="lg" variant="ghost" onClick={stop}>
                  {t('millionaire.stop', { prize: (step > 0 ? LADDER[step - 1] : 0).toLocaleString() })}
                </Button>
              </>
            ) : phase === 'locked' ? (
              <p className="game__ask">{t('millionaire.checking')}</p>
            ) : (
              <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={next}>
                {phase === 'wrong' ? t('games.finish') : step + 1 >= questions.length ? t('millionaire.claim') : t('games.next')}
              </Button>
            )}
          </div>
        </div>

        <ol className="millionaire__ladder" aria-label={t('millionaire.ladder')}>
          {LADDER.map((_, i) => i)
            .reverse()
            .map((i) => (
              <li
                key={i}
                className={[
                  'millionaire__rung',
                  i === step && 'is-now',
                  i < step && 'is-done',
                  SAFE_STEPS.includes(i + 1) && 'is-safe',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span>{i + 1}</span>
                <strong>{LADDER[i].toLocaleString()}</strong>
              </li>
            ))}
        </ol>
      </div>
    </div>
  )
}
