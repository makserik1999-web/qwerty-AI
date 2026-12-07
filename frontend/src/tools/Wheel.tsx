import { useMemo, useRef, useState } from 'react'
import { Button, SegmentedControl, Textarea } from '../components/ui'
import { useClassroom } from '../classroom/context'
import { useI18n } from '../lib/i18n'
import { ToolFrame } from './kit/ToolFrame'
import { usePersistent } from './kit/screen'
import { WheelSpinner, type WheelHandle } from './kit/WheelSpinner'

type Source = 'class' | 'own'

/**
 * Дөңгелек: the wheel, with the class on it or the teacher's own list - topics,
 * questions, tasks. The own list is kept in this browser. Whoever the wheel
 * picks can be taken off for the rest of the lesson.
 */
export function Wheel() {
  const { t } = useI18n()
  const { present, selected } = useClassroom()
  const [source, setSource] = usePersistent<Source>('akron.wheel.source', 'class')
  const [own, setOwn] = usePersistent<string>('akron.wheel.items', '')
  const [removed, setRemoved] = useState<string[]>([])
  const [winner, setWinner] = useState<{ key: string; label: string } | null>(null)
  const wheel = useRef<WheelHandle>(null)

  // Keyed by position as well as text: two identical entries are two segments.
  const entries = useMemo(() => {
    const all =
      source === 'class'
        ? present.map((s) => s.name)
        : own
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .slice(0, 60)
    return all.map((label, i) => ({ key: `${i}:${label}`, label })).filter((e) => !removed.includes(e.key))
  }, [own, present, removed, source])
  const items = entries.map((e) => e.label)

  return (
    <ToolFrame title={t('tool.wheel')} usesClass={source === 'class'}>
      <div className="wheel-tool">
        <div className="wheel-tool__side stack stack-md">
          <SegmentedControl
            label={t('wheel.source')}
            value={source}
            onChange={(value: Source) => {
              setSource(value)
              setRemoved([])
              setWinner(null)
            }}
            options={[
              { value: 'class', label: selected ? selected.name : t('wheel.fromClass') },
              { value: 'own', label: t('wheel.own') },
            ]}
          />
          {source === 'own' ? (
            <Textarea
              aria-label={t('wheel.ownLabel')}
              value={own}
              rows={8}
              placeholder={t('wheel.ownPlaceholder')}
              onChange={(event) => {
                setOwn(event.target.value)
                setRemoved([])
                setWinner(null)
              }}
            />
          ) : null}
          {winner ? (
            <div className="wheel-tool__winner" aria-live="polite">
              <span className="wheel-tool__winner-name">{winner.label}</span>
              <Button
                variant="ghost"
                icon="close"
                onClick={() => {
                  setRemoved((prev) => [...prev, winner.key])
                  setWinner(null)
                }}
              >
                {t('wheel.remove')}
              </Button>
            </div>
          ) : null}
          {removed.length ? (
            <Button variant="ghost" icon="refresh" onClick={() => setRemoved([])}>
              {t('wheel.restore', { n: removed.length })}
            </Button>
          ) : null}
          {items.length < 2 ? <p className="text-secondary">{t('wheel.needTwo')}</p> : null}
        </div>
        <div className="wheel-tool__wheel">
          <WheelSpinner
            ref={wheel}
            items={items}
            label={t('wheel.spin')}
            onSpinStart={() => setWinner(null)}
            onResult={(index) => setWinner(entries[index] ?? null)}
          />
          <Button variant="primary" size="lg" disabled={items.length < 2} onClick={() => wheel.current?.spin()}>
            {t('wheel.spin')}
          </Button>
        </div>
      </div>
    </ToolFrame>
  )
}
