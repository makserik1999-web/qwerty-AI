import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Button, Card, EmptyState, Skeleton, useToast } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { Attendance } from '../Attendance'
import { RosterEditor } from '../RosterEditor'
import { deleteClass, type ClassRoom } from '../api'
import { useClassroom } from '../context'
import '../classroom.css'

/**
 * «Менің сыныптарым»: the lists the tools and games work with.
 *
 * A class is made by pasting its list; it is edited the same way. Deleting
 * one removes it from the database, there and then - nothing is kept "just in
 * case", since what it holds are children's names.
 */
export function Classes() {
  const { t } = useI18n()
  const { toast } = useToast()
  const { classes, failed, selected, select, reload, put, forget } = useClassroom()
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<ClassRoom | 'new' | null>(null)

  // "Create a class" from a tool lands here with ?new=1.
  useEffect(() => {
    if (params.get('new')) {
      setEditing('new')
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  async function remove(room: ClassRoom) {
    if (!window.confirm(t('classes.deleteConfirm', { name: room.name }))) return
    try {
      await deleteClass(room.id)
      forget(room.id)
      toast(t('classes.deleted'))
    } catch {
      toast(t('classes.error.failed'), 'error')
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1 className="page__title">{t('classes.title')}</h1>
          <p className="page__subtitle">{t('classes.subtitle')}</p>
        </div>
        <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>
          {t('classes.new')}
        </Button>
      </header>

      {failed ? (
        <Alert
          tone="error"
          action={
            <Button icon="refresh" onClick={() => void reload()}>
              {t('common.retry')}
            </Button>
          }
        >
          {t('classes.loadFailed')}
        </Alert>
      ) : null}

      {classes === null && !failed ? <Skeleton height="220px" radius="md" /> : null}

      {classes && !classes.length ? (
        <EmptyState
          icon="users"
          sleeping
          title={t('classes.emptyTitle')}
          body={t('classes.emptyBody')}
          level={2}
          action={
            <Button variant="primary" icon="plus" onClick={() => setEditing('new')}>
              {t('classes.new')}
            </Button>
          }
        />
      ) : null}

      {classes && classes.length && selected ? (
        <div className="classes">
          <nav className="classes__list" aria-label={t('classes.title')}>
            {classes.map((room) => (
              <button
                key={room.id}
                type="button"
                className={room.id === selected.id ? 'classes__item is-active' : 'classes__item'}
                aria-current={room.id === selected.id ? 'true' : undefined}
                onClick={() => select(room.id)}
              >
                <span className="classes__name">{room.name}</span>
                <span className="classes__count">{t('classes.count', { n: room.students.length })}</span>
              </button>
            ))}
          </nav>

          <Card as="section" elevation="flat" className="stack stack-lg">
            <div className="row row-between row-wrap">
              <div className="stack stack-xs">
                <h2 className="classes__title">{selected.name}</h2>
                <span className="text-sm text-secondary">
                  {t('classes.count', { n: selected.students.length })}
                </span>
              </div>
              <div className="row row--actions">
                <Button icon="pencil" onClick={() => setEditing(selected)}>
                  {t('common.edit')}
                </Button>
                <Button variant="quietDanger" icon="trash" onClick={() => void remove(selected)}>
                  {t('common.delete')}
                </Button>
              </div>
            </div>
            <Attendance room={selected} />
          </Card>
        </div>
      ) : null}

      <RosterEditor
        open={editing !== null}
        room={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={(room) => {
          put(room)
          select(room.id)
          setEditing(null)
          toast(t('classes.saved'))
        }}
      />
    </div>
  )
}
