import { Alert, Button, Card, LinkButton, Select, Skeleton } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { Attendance } from './Attendance'
import { useClassroom } from './context'

/**
 * The class in front of the board today, at the top of the tools and games:
 * which class, who is away, and the way to the lists themselves. The class
 * picked here is the class of every tool and game.
 */
export function TodayCard() {
  const { t } = useI18n()
  const { classes, failed, selected, select, reload } = useClassroom()

  if (failed) {
    return (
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
    )
  }
  if (classes === null) return <Skeleton height="140px" radius="md" />
  if (!classes.length || !selected) {
    return (
      <Card as="section" elevation="flat" className="today today--empty">
        <p>{t('today.noClass')}</p>
        <LinkButton to="/app/classes?new=1" variant="primary" icon="plus">
          {t('today.create')}
        </LinkButton>
      </Card>
    )
  }

  return (
    <Card as="section" elevation="flat" className="today stack stack-md">
      <div className="row row-between row-wrap">
        <h2 className="card__title">{t('today.title')}</h2>
        <div className="row today__pick">
          <Select
            aria-label={t('today.class')}
            value={selected.id}
            onChange={(event) => select(event.target.value)}
            options={classes.map((c) => ({ value: c.id, label: c.name }))}
          />
          <LinkButton to="/app/classes" variant="ghost" icon="users">
            {t('today.manage')}
          </LinkButton>
        </div>
      </div>
      <Attendance room={selected} />
    </Card>
  )
}
