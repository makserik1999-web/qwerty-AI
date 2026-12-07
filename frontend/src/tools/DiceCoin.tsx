import { useEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { cryptoRng, randomInt } from './logic'
import { ToolFrame } from './kit/ToolFrame'
import { play } from './kit/sound'

type Mode = 'dice' | 'coin'
type Side = 'heads' | 'tails'

// Where the pips sit on a face of 100x100, for 1 to 6.
const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
}

function Die({ value, rolling }: { value: number; rolling: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={rolling ? 'die is-rolling' : 'die'} role="img" aria-label={String(value)}>
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#fff" stroke="#14203A" strokeWidth="5" />
      {PIPS[value].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="8.5" fill="#14203A" />
      ))}
    </svg>
  )
}

/**
 * Кубик және монета: one to three dice, or a coin - from the browser's crypto
 * source, so nobody can say the board cheats.
 */
export function DiceCoin() {
  const { t } = useI18n()
  const [mode, setMode] = useState<Mode>('dice')
  const [count, setCount] = useState(1)
  const [dice, setDice] = useState<number[]>([6])
  const [rolling, setRolling] = useState(false)
  const [side, setSide] = useState<Side | null>(null)
  const [flips, setFlips] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => window.clearInterval(timer.current), [])

  function roll() {
    if (rolling) return
    setRolling(true)
    play('roll')
    let steps = 0
    window.clearInterval(timer.current)
    timer.current = window.setInterval(() => {
      steps += 1
      setDice(Array.from({ length: count }, () => 1 + randomInt(6, cryptoRng)))
      if (steps >= 8) {
        window.clearInterval(timer.current)
        setRolling(false)
        play('click')
      }
    }, 80)
  }

  function flip() {
    if (rolling) return
    const result: Side = randomInt(2, cryptoRng) ? 'heads' : 'tails'
    setRolling(true)
    setSide(null)
    play('flip')
    setFlips((n) => n + 1)
    window.setTimeout(() => {
      setSide(result)
      setRolling(false)
      play('click')
    }, 1100)
  }

  return (
    <ToolFrame title={t('tool.dice')}>
      <div className="dice-tool stack stack-lg">
        <SegmentedControl
          label={t('tool.dice')}
          value={mode}
          onChange={(value: Mode) => setMode(value)}
          options={[
            { value: 'dice', label: t('dice.dice') },
            { value: 'coin', label: t('dice.coin') },
          ]}
        />

        {mode === 'dice' ? (
          <>
            <SegmentedControl
              label={t('dice.count')}
              value={String(count)}
              onChange={(value: string) => {
                setCount(Number(value))
                setDice(Array.from({ length: Number(value) }, (_, i) => dice[i] ?? 6))
              }}
              options={[1, 2, 3].map((n) => ({ value: String(n), label: String(n) }))}
            />
            <div className="dice-tool__table" aria-live="polite">
              {dice.map((value, i) => (
                <Die key={i} value={value} rolling={rolling} />
              ))}
            </div>
            {count > 1 && !rolling ? (
              <p className="dice-tool__sum">{t('dice.sum', { n: dice.reduce((a, b) => a + b, 0) })}</p>
            ) : null}
            <Button variant="primary" size="lg" icon="dice" disabled={rolling} onClick={roll}>
              {t('dice.roll')}
            </Button>
          </>
        ) : (
          <>
            <div className="coin-stage" aria-live="polite">
              <div
                className={['coin', rolling && 'is-flipping', side === 'tails' && 'is-tails'].filter(Boolean).join(' ')}
                key={flips}
              >
                <span className="coin__face coin__face--heads">{t('dice.heads')}</span>
                <span className="coin__face coin__face--tails">{t('dice.tails')}</span>
              </div>
            </div>
            <p className="dice-tool__sum">{side ? t(side === 'heads' ? 'dice.heads' : 'dice.tails') : ' '}</p>
            <Button variant="primary" size="lg" disabled={rolling} onClick={flip}>
              {t('dice.flip')}
            </Button>
          </>
        )}
      </div>
    </ToolFrame>
  )
}
