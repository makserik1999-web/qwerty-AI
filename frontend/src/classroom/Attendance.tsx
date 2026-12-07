import { useState } from 'react'
import { Button, useToast } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { setAbsent, type ClassRoom } from './api'
import { useClassroom } from './context'

/**
 * Who is here today: every student a big button, tapped to mark away.
 *
 * Large on purpose - it is used at the start of a lesson, often on the board
 * itself. A mark shows at once and is then saved; if the save fails it is
 * taken back and said, rather than left looking saved.
 */
export function Attendance({ room }: { room: ClassRoom }) {
  const { t } = useI18n()
  const { toast } = useToast()
  const { put } = useClassroom()
  const [saving, setSaving] = useState(false)
  const away = new Set(room.absent)
  const present = room.students.length - room.students.filter((s) => away.has(s.id)).length

  async function mark(ids: string[]) {
    const before = room
    put({ ...room, absent: ids })
    setSaving(true)
    try {
      put(await setAbsent(room.id, ids))
    } catch {
      put(before)
      toast(t('today.markFailed'), 'error')
    } finally {
      setSaving(false)
    }
  }

  function toggle(id: string) {
    void mark(away.has(id) ? room.absent.filter((x) => x !== id) : [...room.absent, id])
  }

  if (!room.students.length) {
    return <p className="text-secondary">{t('today.noStudents')}</p>
  }

  return (
    <div className="stack stack-md">
      <div className="row row-between row-wrap">
        <strong className="attendance__count" aria-live="polite">
          {t('today.count', { present, total: room.students.length })}
        </strong>
        {room.absent.length ? (
          <Button size="sm" variant="ghost" icon="check" disabled={saving} onClick={() => void mark([])}>
            {t('today.allHere')}
          </Button>
        ) : null}
      </div>
      <ul className="attendance" aria-label={t('today.title')}>
        {room.students.map((student) => {
          const isAway = away.has(student.id)
          return (
            <li key={student.id}>
              <button
                type="button"
                className={isAway ? 'attendance__student is-away' : 'attendance__student'}
                aria-pressed={isAway}
                onClick={() => toggle(student.id)}
              >
                <span className="attendance__name">{student.name}</span>
                {isAway ? <span className="attendance__mark">{t('today.away')}</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="caption">{t('today.hint')}</p>
    </div>
  )
}
