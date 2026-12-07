import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, SegmentedControl, Stepper, useToast } from '../components/ui'
import { recordGroups } from '../classroom/api'
import { useClassroom } from '../classroom/context'
import { useI18n } from '../lib/i18n'
import { groupSizes, splitIntoGroups, type SplitMode } from './logic'
import { NeedsStudents, ToolFrame } from './kit/ToolFrame'
import { saveScoreTeams, teamColor } from './kit/Scoreboard'
import { play } from './kit/sound'

/**
 * Топқа бөлу: the class into n groups, or into groups of k.
 *
 * Those who were together in the last splits the teacher used are kept apart
 * where it can be done. A split is remembered only when it is used ("Бекіту",
 * or the scoreboard) - splitting again and again to get a good one does not
 * fill the memory with splits nobody worked in.
 */
export function Groups() {
  const { t } = useI18n()
  const { toast } = useToast()
  const navigate = useNavigate()
  const { selected, present, put } = useClassroom()
  const [mode, setMode] = useState<SplitMode>('count')
  const [n, setN] = useState(4)
  const [groups, setGroups] = useState<string[][] | null>(null)
  const [kept, setKept] = useState(false)

  const names = useMemo(() => new Map(present.map((s) => [s.id, s.name])), [present])
  const max = Math.max(2, present.length)
  const size = Math.min(n, max)
  const preview = groupSizes(present.length, mode, size)

  function split() {
    const ids = present.map((s) => s.id)
    setGroups(splitIntoGroups(ids, mode, size, selected?.recentGroups ?? []))
    setKept(false)
    play('roll')
  }

  async function keep(): Promise<boolean> {
    if (!selected || !groups) return false
    if (kept) return true
    try {
      put(await recordGroups(selected.id, groups))
      setKept(true)
      return true
    } catch {
      toast(t('groups.keepFailed'), 'error')
      return false
    }
  }

  async function toScoreboard() {
    if (!groups) return
    await keep()
    saveScoreTeams(groups.map((_, i) => t('groups.name', { n: i + 1 })))
    navigate('/app/tools/score')
  }

  return (
    <ToolFrame title={t('tool.groups')} usesClass>
      <NeedsStudents min={2} />
      {present.length >= 2 ? (
        <div className="stack stack-lg">
          <div className="tool__panel row row-wrap groups__controls">
            <SegmentedControl
              label={t('groups.mode')}
              value={mode}
              onChange={(value: SplitMode) => {
                setMode(value)
                setGroups(null)
              }}
              options={[
                { value: 'count', label: t('groups.byCount') },
                { value: 'size', label: t('groups.bySize') },
              ]}
            />
            <Stepper
              label={mode === 'count' ? t('groups.count') : t('groups.size')}
              value={size}
              min={mode === 'count' ? 2 : 2}
              max={max}
              onChange={(value) => {
                setN(value)
                setGroups(null)
              }}
              decreaseLabel={t('common.less')}
              increaseLabel={t('common.more')}
            />
            <span className="text-secondary">
              {t('groups.preview', { groups: preview.length, sizes: [...new Set(preview)].join('–') })}
            </span>
            <Button variant="primary" size="lg" icon="shuffle" onClick={split}>
              {groups ? t('groups.again') : t('groups.split')}
            </Button>
          </div>

          {groups ? (
            <>
              <ol className="groups">
                {groups.map((group, index) => (
                  <li key={index} className="groups__group" style={{ '--team': teamColor(index) } as React.CSSProperties}>
                    <h2 className="groups__title">
                      {t('groups.name', { n: index + 1 })}
                      <span className="groups__size">{group.length}</span>
                    </h2>
                    <ul className="groups__members">
                      {group.map((id) => (
                        <li key={id}>{names.get(id)}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
              <div className="row row-wrap row--actions">
                <Button icon={kept ? 'check' : 'pin'} disabled={kept} onClick={() => void keep()}>
                  {kept ? t('groups.kept') : t('groups.keep')}
                </Button>
                <Button icon="trophy" onClick={() => void toScoreboard()}>
                  {t('groups.toScoreboard')}
                </Button>
              </div>
              <p className="caption">{t('groups.memoryHint')}</p>
            </>
          ) : null}
        </div>
      ) : null}
    </ToolFrame>
  )
}
