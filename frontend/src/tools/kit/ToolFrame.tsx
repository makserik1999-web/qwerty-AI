import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Icon, LinkButton, Select } from '../../components/ui'
import { useClassroom } from '../../classroom/context'
import { useI18n } from '../../lib/i18n'
import { useFullscreen } from './screen'
import { useMuted } from './sound'

/**
 * Every tool and game sits in this: a way back, its name, the class it works
 * with, the sound switch and full screen. In full screen the type grows and
 * the page's chrome is gone - what is left is for the back of the room.
 */
export function ToolFrame({
  title,
  back = '/app/tools',
  backLabel,
  usesClass = false,
  children,
}: {
  title: string
  back?: string
  backLabel?: string
  /** Shows the class picker: the tools that work with the list. */
  usesClass?: boolean
  children: React.ReactNode
}) {
  const { t } = useI18n()
  const frame = useRef<HTMLElement>(null)
  const { active, pseudo, toggle } = useFullscreen(frame)
  const [muted, setMuted] = useMuted()

  return (
    <section
      ref={frame}
      className={['tool', active && 'is-full', pseudo && 'is-pseudo-full'].filter(Boolean).join(' ')}
    >
      <header className="tool__bar">
        <Link to={back} className="tool__back">
          <Icon name="chevronLeft" size={20} />
          <span>{backLabel ?? t('nav.tools')}</span>
        </Link>
        <h1 className="tool__title">{title}</h1>
        <div className="tool__controls">
          {usesClass ? <ClassBar /> : null}
          <button
            type="button"
            className="tool__icon-btn"
            aria-pressed={muted}
            aria-label={muted ? t('tools.soundOn') : t('tools.soundOff')}
            title={muted ? t('tools.soundOn') : t('tools.soundOff')}
            onClick={() => setMuted(!muted)}
          >
            <Icon name={muted ? 'volumeOff' : 'volumeOn'} size={22} />
          </button>
          <button
            type="button"
            className="tool__icon-btn"
            aria-pressed={active}
            aria-label={active ? t('tools.exitFullscreen') : t('tools.fullscreen')}
            title={active ? t('tools.exitFullscreen') : t('tools.fullscreen')}
            onClick={() => void toggle()}
          >
            <Icon name="maximize" size={22} />
          </button>
        </div>
      </header>
      <div className="tool__body">{children}</div>
    </section>
  )
}

/** The class the tool works with, and how many are here today. */
export function ClassBar() {
  const { t } = useI18n()
  const { classes, selected, select, present } = useClassroom()
  if (classes === null) return null
  if (!selected) {
    return (
      <LinkButton to="/app/classes?new=1" size="sm" icon="plus">
        {t('today.create')}
      </LinkButton>
    )
  }
  return (
    <div className="class-bar">
      <Select
        aria-label={t('today.class')}
        value={selected.id}
        onChange={(event) => select(event.target.value)}
        options={classes.map((c) => ({ value: c.id, label: c.name }))}
      />
      <Link to="/app/tools" className="class-bar__count" title={t('today.title')}>
        <Icon name="users" size={18} />
        {present.length}/{selected.students.length}
      </Link>
    </div>
  )
}

/** Shown in place of a tool that needs students when there are none here. */
export function NeedsStudents({ min = 1 }: { min?: number }) {
  const { t } = useI18n()
  const { classes, selected, present } = useClassroom()
  if (classes === null || present.length >= min) return null
  return (
    <div className="tool__notice">
      <p>{selected ? t('tools.needStudents', { n: min }) : t('today.noClass')}</p>
      <LinkButton to={selected ? '/app/tools' : '/app/classes?new=1'} variant="primary">
        {selected ? t('today.title') : t('today.create')}
      </LinkButton>
    </div>
  )
}
