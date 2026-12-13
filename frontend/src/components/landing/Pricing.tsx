import { useEffect, useState } from 'react'
import { getPublicPlans, type PublicPlans } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { cx } from '../../lib/utils'
import { Badge, Icon, LinkButton } from '../ui'
import type { Audience } from './Features'

/** What the page shows before the prices arrive, or if they never do: the
 *  plans as they were seeded. The server's are the real ones - an admin can
 *  change a price without a deploy - so these are only ever a first frame. */
export const FALLBACK_PLANS: PublicPlans = {
  offers: [
    { _id: 'ustaz_month', kind: 'subscription', title: 'Ұстаз · ай', price: 4990, period: 'month', audience: 'teacher',
      limits: { videos: 20, assessments: 20, quiz_drafts: null, lesson_plans: 40 } },
    { _id: 'ustaz_year', kind: 'subscription', title: 'Ұстаз · оқу жылы', price: 29900, period: 'school_year',
      audience: 'teacher', limits: { videos: 20, assessments: 20, quiz_drafts: null, lesson_plans: 40 } },
    { _id: 'videos_10', kind: 'addon', title: '+10 видео', price: 990, videos: 10, audience: 'teacher' },
    { _id: 'oqushy_month', kind: 'subscription', title: 'Оқушы · ай', price: 1990, period: 'month', audience: 'student',
      limits: { videos: 8, assessments: 0, quiz_drafts: 0, lesson_plans: 0 } },
  ],
  trial_limits: { videos: 2, assessments: 2, quiz_drafts: 3, lesson_plans: 2 },
  free: { student_answers_per_day: 15, student_paid_answers_per_day: 100, games_per_week: 2, guest_questions: 2 },
  // Never assumed: a launch offer is shown only when the server says it is on.
  promo: null,
}

export function usePublicPlans(): PublicPlans {
  const [plans, setPlans] = useState<PublicPlans>(FALLBACK_PLANS)
  useEffect(() => {
    getPublicPlans().then(setPlans).catch(() => undefined)
  }, [])
  return plans
}

export function money(price: number): string {
  // Thin, unbreakable thousands - "4 990 ₸", never "4 990\n₸".
  return `${price.toLocaleString('ru-RU')} ₸`
}

interface Card {
  key: string
  name: string
  price: string
  per?: string
  note: string
  items: string[]
  featured?: boolean
  /** The plain price, struck through, while the launch price applies. */
  oldPrice?: string
  /** The launch offer's two lines: who gets it, and how many places are left. */
  promo?: { first: string; left: string }
}

function PlanCard({ card }: { card: Card }) {
  const { t } = useI18n()
  return (
    <li className={cx('price-card', card.featured && 'price-card--featured', card.promo && 'price-card--promo')}>
      {card.promo ? (
        <span className="price-card__ribbon">
          <Icon name="clock" size={16} />
          {t('landing.promo.hurry')}
        </span>
      ) : null}
      <div className="price-card__head">
        <h3 className="price-card__name">{card.name}</h3>
        {card.featured && !card.promo ? <Badge tone="accent">{t('landing.price.popular')}</Badge> : null}
      </div>
      <p className="price-card__price">
        {card.oldPrice ? (
          <s className="price-card__old" aria-label={t('landing.promo.was', { price: card.oldPrice })}>
            {card.oldPrice}
          </s>
        ) : null}
        <span className={cx('price-card__amount', card.oldPrice && 'price-card__amount--promo')}>{card.price}</span>
        {card.per ? <span className="text-secondary"> {card.per}</span> : null}
      </p>
      {card.promo ? (
        <p className="price-card__promo">
          <strong>{card.promo.first}</strong>
          <span>{card.promo.left}</span>
        </p>
      ) : (
        <p className="caption price-card__note">{card.note}</p>
      )}
      <ul className="price-card__items">
        {card.items.map((item) => (
          <li key={item}>
            <Icon name="check" size={16} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <LinkButton to="/signup" variant={card.featured ? 'primary' : 'secondary'} className="price-card__cta">
        {card.featured ? t('landing.price.choose') : t('landing.hero.cta')}
      </LinkButton>
    </li>
  )
}

/**
 * The prices, for somebody who has not signed up. One audience at a time - a
 * teacher does not need the student's plans in the way, and the other way
 * round - chosen by the switch the features above share.
 */
export function Pricing({ audience, plans }: { audience: Audience; plans: PublicPlans }) {
  const { t } = useI18n()
  const offer = (id: string) => plans.offers.find((o) => o._id === id)
  const month = offer('ustaz_month')
  const year = offer('ustaz_year')
  const addon = offer('videos_10')
  const student = offer('oqushy_month')
  const trial = plans.trial_limits ?? {}
  const free = plans.free
  // The launch offer on the monthly Ұстаз, while the server says it is on.
  const launch = plans.promo && plans.promo.plan_id === 'ustaz_month' ? plans.promo : null
  const perMonth = t('landing.price.perMonth')
  const count = (n: number | null | undefined) => (n === null || n === undefined ? null : n)

  const teacher: Card[] = [
    {
      key: 'free',
      name: t('landing.price.free.name'),
      price: money(0),
      note: t('landing.price.free.teacherNote'),
      items: [
        t('landing.price.item.library'),
        t('landing.price.item.tools'),
        t('landing.price.item.games', { count: free.games_per_week }),
      ],
    },
    {
      key: 'trial',
      name: t('landing.price.trial.name'),
      price: money(0),
      note: t('landing.price.trial.note'),
      items: [
        t('landing.price.item.videos', { count: trial.videos ?? 0 }),
        t('landing.price.item.assessments', { count: trial.assessments ?? 0 }),
        t('landing.price.item.quizzes', { count: trial.quiz_drafts ?? 0 }),
        t('landing.price.item.plans', { count: trial.lesson_plans ?? 0 }),
        t('landing.price.item.watermark'),
      ],
    },
    ...(month
      ? [{
          key: 'ustaz',
          name: t('landing.price.ustaz.name'),
          price: money(month.price),
          per: perMonth,
          note: year ? t('landing.price.ustaz.year', { price: money(year.price) }) : '',
          featured: true,
          ...(launch && month.old_price
            ? {
                oldPrice: money(month.old_price),
                promo: {
                  first: t('landing.promo.first', { slots: launch.slots }),
                  left: t('landing.promo.left', { left: launch.left }),
                },
              }
            : {}),
          items: [
            t('landing.price.item.videosMonth', { count: month.limits?.videos ?? 0 }),
            t('landing.price.item.assessmentsMonth', { count: month.limits?.assessments ?? 0 }),
            count(month.limits?.quiz_drafts) === null
              ? t('landing.price.item.quizzesUnlimited')
              : t('landing.price.item.quizzes', { count: month.limits?.quiz_drafts ?? 0 }),
            t('landing.price.item.plansMonth', { count: month.limits?.lesson_plans ?? 0 }),
            t('landing.price.item.gamesUnlimited'),
            t('landing.price.item.hd'),
          ],
        }]
      : []),
  ]

  const students: Card[] = [
    {
      key: 'free',
      name: t('landing.price.free.name'),
      price: money(0),
      note: t('landing.price.free.studentNote'),
      items: [
        t('landing.price.item.answersDay', { count: free.student_answers_per_day }),
        t('landing.price.item.showcase'),
        t('landing.price.item.join'),
      ],
    },
    ...(student
      ? [{
          key: 'oqushy',
          name: t('landing.price.oqushy.name'),
          price: money(student.price),
          per: perMonth,
          note: t('landing.price.oqushy.note'),
          featured: true,
          items: [
            t('landing.price.item.ownVideos', { count: student.limits?.videos ?? 0 }),
            t('landing.price.item.answersUnlimited'),
            t('landing.price.item.noWatermark'),
          ],
        }]
      : []),
  ]

  const cards = audience === 'teacher' ? teacher : students
  return (
    <div className="stack stack-lg">
      <ul className={cx('price-grid', cards.length === 2 && 'price-grid--two')}>
        {cards.map((card) => (
          <PlanCard key={card.key} card={card} />
        ))}
      </ul>
      <p className="caption price-foot">
        {audience === 'teacher' && addon
          ? `${t('landing.price.addon', { count: addon.videos ?? 10, price: money(addon.price) })} `
          : ''}
        {t('landing.pricing.note')}
      </p>
    </div>
  )
}
