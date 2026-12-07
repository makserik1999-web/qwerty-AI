import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Field, Input, Modal, SegmentedControl, Textarea } from '../components/ui'
import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import type { StringKey } from '../lib/strings'
import { createClass, updateClass, type ClassRoom } from './api'
import { MAX_STUDENTS, keepIds, parseRoster, type NameOrder } from './roster'

const ERRORS: Record<string, StringKey> = {
  class_name_required: 'classes.error.nameRequired',
  class_exists: 'classes.error.exists',
  too_many_classes: 'classes.error.tooManyClasses',
}

const MAX_CLASSES = 30

/**
 * A class: its name and the list, pasted in one go.
 *
 * What will be stored is shown under the box as it is typed - «Аты Т.» and
 * nothing more - so the teacher sees the shortening before saving, not after.
 * Editing puts the saved list back in the same box; ids follow the names, so
 * nobody marked away today comes back by being re-saved.
 */
export function RosterEditor({
  open,
  room,
  onClose,
  onSaved,
}: {
  open: boolean
  /** null for a new class. */
  room: ClassRoom | null
  onClose: () => void
  onSaved: (room: ClassRoom) => void
}) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [order, setOrder] = useState<NameOrder>('surname-first')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setName(room?.name ?? '')
    setText(room ? room.students.map((s) => s.name).join('\n') : '')
    setError('')
  }, [open, room])

  const parsed = useMemo(() => parseRoster(text, order), [text, order])

  async function save(event?: React.FormEvent) {
    event?.preventDefault()
    if (!name.trim()) {
      setError(t('classes.error.nameRequired'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const students = keepIds(parsed.names, room?.students ?? [])
      const saved = room
        ? await updateClass(room.id, { name: name.trim(), students })
        : await createClass(name.trim(), students)
      onSaved(saved)
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.reason : ''
      setError(t(ERRORS[code] ?? 'classes.error.failed', { max: MAX_CLASSES }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title={t(room ? 'classes.editor.editTitle' : 'classes.editor.newTitle')}
      onClose={busy ? () => undefined : onClose}
      closeLabel={t('common.close')}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" loading={busy} onClick={() => void save()}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form className="stack stack-md" onSubmit={save}>
        <Field label={t('classes.editor.name')}>
          {(props) => (
            <Input
              {...props}
              value={name}
              maxLength={20}
              autoFocus={!room}
              placeholder={t('classes.editor.namePlaceholder')}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>

        <Field label={t('classes.editor.list')} hint={t('classes.editor.listHint')}>
          {(props) => (
            <Textarea
              {...props}
              value={text}
              rows={8}
              spellCheck={false}
              placeholder={t('classes.editor.listPlaceholder')}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>

        <SegmentedControl
          label={t('classes.editor.order')}
          value={order}
          onChange={setOrder}
          options={[
            { value: 'surname-first', label: t('classes.editor.surnameFirst') },
            { value: 'name-first', label: t('classes.editor.nameFirst') },
          ]}
        />

        <section className="roster-preview" aria-live="polite">
          <h3 className="roster-preview__title">
            {t('classes.editor.preview', { n: parsed.names.length })}
          </h3>
          {parsed.names.length ? (
            <ol className="roster-preview__list">
              {parsed.names.map((student, index) => (
                <li
                  key={`${index}-${student}`}
                  className={parsed.duplicates.includes(student) ? 'is-duplicate' : undefined}
                >
                  {student}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-secondary">{t('classes.editor.previewEmpty')}</p>
          )}
          <p className="caption">{t('classes.editor.privacy')}</p>
        </section>

        {parsed.duplicates.length ? (
          <Alert tone="warning">
            {t('classes.editor.duplicates', { names: parsed.duplicates.join(', ') })}
          </Alert>
        ) : null}
        {parsed.overflow ? (
          <Alert tone="warning">
            {t('classes.editor.overflow', { max: MAX_STUDENTS, n: parsed.overflow })}
          </Alert>
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
      </form>
    </Modal>
  )
}
