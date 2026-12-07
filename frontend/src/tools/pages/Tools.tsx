import { TodayCard } from '../../classroom/TodayCard'
import { useI18n } from '../../lib/i18n'
import '../../classroom/classroom.css'

/**
 * «Мұғалім құралдары»: the lesson's own tools, free for every teacher.
 *
 * The class picked at the top - and who is away today - is what every tool
 * below works with.
 */
export function Tools() {
  const { t } = useI18n()
  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1 className="page__title">{t('tools.title')}</h1>
          <p className="page__subtitle">{t('tools.subtitle')}</p>
        </div>
      </header>
      <TodayCard />
    </div>
  )
}
