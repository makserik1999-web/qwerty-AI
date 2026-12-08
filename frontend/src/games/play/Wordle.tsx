import { useCallback, useEffect, useState } from 'react'
import { Button, Icon } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { Confetti } from '../kit/Confetti'
import { Finale, Host, useHost } from '../kit/stage'
import { KEYBOARD, keyStates, letters, scoreGuess, WORDLE_TRIES } from '../logic'
import type { PlayProps } from './types'

type Status = 'play' | 'won' | 'lost'

/**
 * «Сөзл»: the class guesses a key word of the topic in six tries. Each try
 * colours its letters - in place, in the word, not there. Typed on the
 * board's keyboard or on the one on screen, which has the Kazakh letters.
 * There is no Kazakh dictionary to check against, so any word of the right
 * length is a try; the hint is there when the class is stuck.
 */
export function Wordle({ content, lang, onExit }: PlayProps<'wordle'>) {
  const { t } = useI18n()
  const words = content.words
  const [index, setIndex] = useState(0)
  const [guesses, setGuesses] = useState<string[]>([])
  const [current, setCurrent] = useState<string[]>([])
  const [status, setStatus] = useState<Status>('play')
  const [hint, setHint] = useState(false)
  const [shake, setShake] = useState(0)
  const [solved, setSolved] = useState(0)
  const [fire, setFire] = useState(0)
  const [done, setDone] = useState(false)
  const host = useHost()

  const answer = words[index].word
  const size = letters(answer).length
  const keys = keyStates(guesses, answer)
  const rows = KEYBOARD[lang === 'ru' ? 'ru' : 'kk']

  const type = useCallback(
    (key: string) => {
      if (status !== 'play') return
      if (key === 'ENTER') {
        if (current.length !== size) {
          setShake((n) => n + 1)
          play('fail')
          return
        }
        const guess = current.join('')
        const next = [...guesses, guess]
        setGuesses(next)
        setCurrent([])
        if (guess === answer) {
          setStatus('won')
          setSolved((n) => n + 1)
          setFire((n) => n + 1)
          play('win')
          host.react('joy', 2500)
        } else if (next.length >= WORDLE_TRIES) {
          setStatus('lost')
          play('fail')
          host.react('sad', 2500)
        } else {
          play('flip')
          if (scoreGuess(guess, answer).some((s) => s === 'hit')) host.react('surprise', 900)
        }
        return
      }
      if (key === 'BACK') {
        setCurrent((c) => c.slice(0, -1))
        return
      }
      if (current.length < size) {
        setCurrent((c) => [...c, key])
        play('click')
      }
    },
    [status, current, size, guesses, answer, host],
  )

  // The board's own keyboard works too.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target
      if (target instanceof Element && target.closest('input, textarea, select')) return
      if (event.key === 'Enter') type('ENTER')
      else if (event.key === 'Backspace') type('BACK')
      else if (event.key.length === 1 && /\p{L}/u.test(event.key)) type(event.key.toLocaleUpperCase('kk'))
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [type])

  function nextWord() {
    if (index + 1 >= words.length) {
      setDone(true)
      return
    }
    setIndex(index + 1)
    setGuesses([])
    setCurrent([])
    setStatus('play')
    setHint(false)
  }

  function again() {
    setIndex(0)
    setGuesses([])
    setCurrent([])
    setStatus('play')
    setHint(false)
    setSolved(0)
    setDone(false)
  }

  if (done) {
    return (
      <Finale
        title={t('wordle.result', { n: solved, total: words.length })}
        happy={solved > 0}
        onAgain={again}
        onExit={onExit}
      />
    )
  }

  return (
    <div className="game game--wordle">
      <Confetti fire={fire} />
      <div className="game__top">
        <p className="game__ask">{t('wordle.wordOf', { n: index + 1, total: words.length, size })}</p>
        <Host emotion={host.emotion} />
      </div>

      <div className="wordle__grid" style={{ '--size': size } as React.CSSProperties}>
        {Array.from({ length: WORDLE_TRIES }, (_, row) => {
          const guess = guesses[row]
          const scored = guess ? scoreGuess(guess, answer) : null
          const shown = guess ? letters(guess) : row === guesses.length ? current : []
          const shaking = row === guesses.length && shake > 0
          return (
            // A new key each time, so the shake plays again.
            <div key={shaking ? `${row}-${shake}` : row} className={['wordle__row', shaking && 'is-shaking'].filter(Boolean).join(' ')}>
              {Array.from({ length: size }, (_, col) => (
                <span
                  key={col}
                  className={['wordle__tile', scored ? `is-${scored[col]}` : shown[col] ? 'is-typed' : ''].filter(Boolean).join(' ')}
                  style={{ '--i': col } as React.CSSProperties}
                >
                  {shown[col] ?? ''}
                </span>
              ))}
            </div>
          )
        })}
      </div>

      {status !== 'play' ? (
        <div className="wordle__end">
          <p className={status === 'won' ? 'wordle__verdict is-won' : 'wordle__verdict'}>
            {status === 'won' ? t('wordle.won') : t('wordle.lost', { word: answer })}
          </p>
          <p className="wordle__hint">{words[index].hint}</p>
          <Button variant="primary" size="lg" iconAfter="arrowRight" onClick={nextWord}>
            {index + 1 >= words.length ? t('games.finish') : t('wordle.next')}
          </Button>
        </div>
      ) : (
        <div className="wordle__help">
          {hint ? (
            <p className="wordle__hint">{words[index].hint}</p>
          ) : (
            <Button icon="lightbulb" onClick={() => setHint(true)}>
              {t('wordle.hint')}
            </Button>
          )}
        </div>
      )}

      <div className="wordle__keyboard" aria-label={t('wordle.keyboard')}>
        {rows.map((row, r) => (
          <div key={r} className="wordle__keys">
            {r === rows.length - 1 ? (
              <button type="button" className="wordle__key wordle__key--wide" onClick={() => type('ENTER')}>
                {t('wordle.enter')}
              </button>
            ) : null}
            {row.map((key) => (
              <button
                key={key}
                type="button"
                className={['wordle__key', keys.get(key) ? `is-${keys.get(key)}` : ''].filter(Boolean).join(' ')}
                onClick={() => type(key)}
              >
                {key}
              </button>
            ))}
            {r === rows.length - 1 ? (
              <button type="button" className="wordle__key wordle__key--wide" aria-label={t('wordle.erase')} onClick={() => type('BACK')}>
                <Icon name="chevronLeft" size={22} />
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
