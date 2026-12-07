import { Link } from 'react-router-dom'
import { Logo } from '../components/layout/Logo'
import { useI18n } from '../lib/i18n'
import { useStore } from '../lib/store'
import { Mascot } from '../mascot/Mascot'

/**
 * An address that leads nowhere. It used to send everyone silently to the
 * landing page, which left a teacher with a mistyped link wondering where the
 * thing they wanted had gone. Now it says so - and the mascot sleeps, as it
 * does wherever there is nothing to show.
 */
export function NotFound() {
  const { t } = useI18n()
  const { user } = useStore()
  return (
    <main className="legal" id="main">
      <div className="legal__inner">
        <header className="legal__head">
          <Logo to={user ? '/app/explain' : '/'} />
        </header>
        <div className="empty not-found">
          <Mascot emotion="sleep" size={180} className="mascot-inline" />
          <h1 className="page__title">{t('notFound.title')}</h1>
          <p className="empty__body">{t('notFound.body')}</p>
          <Link to={user ? '/app/explain' : '/'} className="btn btn--primary btn--md">
            {t('notFound.home')}
          </Link>
        </div>
      </div>
    </main>
  )
}
