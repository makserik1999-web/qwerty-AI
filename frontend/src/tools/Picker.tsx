import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/ui'
import { useClassroom } from '../classroom/context'
import { useI18n } from '../lib/i18n'
import { cryptoRng, pickNext, randomInt } from './logic'
import { NeedsStudents, ToolFrame } from './kit/ToolFrame'
import { usePersistent } from './kit/screen'
import { play } from './kit/sound'

interface Round {
  day: string
  asked: string[]
}

function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
}

/**
 * Кездейсоқ оқушы: a student at random, nobody twice until everyone has been
 * asked. Who has been asked is kept per class for the day, so going to another
 * tool and back - or a reload - does not start the round again.
 */
export function Picker() {
  const { t } = useI18n()
  const { selected, present } = useClassroom()
  const [rounds, setRounds] = usePersistent<Record<string, Round>>('akron.picker.v1', {})
  const [shown, setShown] = useState<string | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [freshRound, setFreshRound] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearInterval(timer.current), [])

  const names = useMemo(() => new Map(present.map((s) => [s.id, s.name])), [present])
  const round = selected ? rounds[selected.id] : undefined
  const asked = round && round.day === today() ? round.asked : []
  const askedHere = asked.filter((id) => names.has(id))

  function save(list: string[]) {
    if (!selected) return
    setRounds((prev) => ({ ...prev, [selected.id]: { day: today(), asked: list } }))
  }

  function pick() {
    if (spinning || !present.length) return
    const next = pickNext(
      present.map((s) => s.id),
      asked,
    )
    if (!next.id) return
    setFreshRound(next.fresh)
    setSpinning(true)
    // A moment of names flickering past before the one is shown: the class
    // watches the board, not the teacher's hand.
    const ids = present.map((s) => s.id)
    let steps = 0
    const total = 16
    window.clearInterval(timer.current)
    timer.current = window.setInterval(() => {
      steps += 1
      if (steps >= total) {
        window.clearInterval(timer.current)
        setShown(next.id)
        setSpinning(false)
        save(next.asked)
        play('success')
        return
      }
      setShown(ids[randomInt(ids.length, cryptoRng)])
      play('tick')
    }, 70)
  }

  return (
    <ToolFrame title={t('tool.picker')} usesClass>
      <NeedsStudents min={1} />
      {present.length ? (
        <div className="picker stack stack-lg">
          <div className={spinning ? 'picker__stage is-spinning' : 'picker__stage'} aria-live="polite">
            {shown ? <span className="picker__name">{names.get(shown)}</span> : (
              <span className="picker__hint">{t('picker.hint')}</span>
            )}
          </div>
          {freshRound && !spinning ? <p className="picker__round">{t('picker.newRound')}</p> : null}
          <div className="row row-wrap picker__actions">
            <Button variant="primary" size="lg" icon="target" disabled={spinning} onClick={pick}>
              {t('picker.pick')}
            </Button>
            <Button
              variant="ghost"
              icon="refresh"
              disabled={spinning || !askedHere.length}
              onClick={() => {
                save([])
                setShown(null)
                setFreshRound(false)
              }}
            >
              {t('picker.reset')}
            </Button>
          </div>
          <div className="stack stack-sm">
            <strong>{t('picker.asked', { n: askedHere.length, total: present.length })}</strong>
            <ul className="picker__list">
              {present.map((student) => (
                <li key={student.id} className={askedHere.includes(student.id) ? 'is-asked' : undefined}>
                  {student.name}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </ToolFrame>
  )
}
