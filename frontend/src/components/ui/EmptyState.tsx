import { Icon, type IconName } from './Icon'
import { Mascot } from '../../mascot/Mascot'
import { useMascot } from '../../mascot/context'

interface EmptyStateProps {
  icon?: IconName
  title: string
  body?: string
  action?: React.ReactNode
  /** Heading level, so the page keeps a correct outline. */
  level?: 2 | 3
  /** An empty list: the mascot sleeps here instead of the icon, if it is on. */
  sleeping?: boolean
}

export function EmptyState({
  icon = 'lightbulb',
  title,
  body,
  action,
  level = 3,
  sleeping = false,
}: EmptyStateProps) {
  const Heading = `h${level}` as 'h2' | 'h3'
  const { enabled } = useMascot()
  return (
    <div className="empty">
      {sleeping && enabled ? (
        <Mascot emotion="sleep" size={104} className="mascot-inline" />
      ) : (
        <span className="empty__icon">
          <Icon name={icon} size={24} />
        </span>
      )}
      <Heading className="card__title">{title}</Heading>
      {body ? <p className="empty__body">{body}</p> : null}
      {action}
    </div>
  )
}
