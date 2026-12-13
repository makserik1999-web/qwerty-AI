import { useState } from 'react'
import { AnimationPlayer, ScenePreview } from '../components/anim/AnimationPlayer'
import { SCENE_TITLES } from '../components/anim/scenes'
import { Features, type Audience } from '../components/landing/Features'
import { GuestDemo } from '../components/landing/GuestDemo'
import { money, Pricing, usePublicPlans } from '../components/landing/Pricing'
import { Footer } from '../components/layout/Footer'
import { PublicHeader } from '../components/layout/PublicHeader'
import { AnchorButton, Avatar, Badge, Card, Icon, LinkButton, SegmentedControl } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { CONTACT, LANDING_EXAMPLES, TEAM } from '../lib/mockData'
import type { StringKey } from '../lib/strings'

/**
 * The page for somebody deciding whether to sign up.
 *
 * In the order that question is answered: what it is (the hero), what an
 * answer is like (asking one, no account needed), what it all does, what it
 * costs. The features and the prices are for one reader at a time - teacher
 * or student, one switch for both - so neither reads the other's plans.
 */
export function Landing() {
  const { t, lang } = useI18n()
  const [audience, setAudience] = useState<Audience>('teacher')
  const plans = usePublicPlans()
  const studentPlan = plans.offers.find((o) => o._id === 'oqushy_month')
  const audiences = [
    { value: 'teacher' as const, label: t('landing.audience.teacher') },
    { value: 'student' as const, label: t('landing.audience.student') },
  ]

  return (
    <div className="landing">
      <PublicHeader />

      <main id="main">
        {/* Hero ------------------------------------------------------------ */}
        <section className="section hero">
          <div className="container hero__inner">
            <div className="hero__copy">
              {plans.promo ? (
                // The launch price, where nobody can miss it; to the card below.
                <a className="promo-pill" href="#pricing">
                  <span className="promo-pill__tag">{t('landing.promo.hurry')}</span>
                  <span className="promo-pill__text">
                    {t('landing.promo.pill', {
                      price: money(plans.promo.price),
                      slots: plans.promo.slots,
                    })}
                    <Icon name="arrowRight" size={16} />
                  </span>
                </a>
              ) : (
                <p className="eyebrow">{t('app.tagline')}</p>
              )}
              <h1>{t('landing.hero.title')}</h1>
              <p className="text-lg text-secondary measure">
                {t('landing.hero.subtitle')}
              </p>
              <div className="row row-wrap">
                <LinkButton
                  to="/signup"
                  variant="primary"
                  size="lg"
                  iconAfter="arrowRight"
                >
                  {t('landing.hero.cta')}
                </LinkButton>
                <AnchorButton href="#try" variant="secondary" size="lg">
                  {t('landing.hero.secondary')}
                </AnchorButton>
              </div>
            </div>

            <div className="hero__media">
              <AnimationPlayer
                scene="pythagoras"
                duration={42}
                title={SCENE_TITLES.pythagoras}
                autoPlay
              />
              <p className="caption">{t('landing.hero.caption')}</p>
            </div>
          </div>
        </section>

        {/* Try it, no account ---------------------------------------------- */}
        <section className="section section--surface" id="try">
          <div className="container">
            <GuestDemo />
          </div>
        </section>

        {/* What it does ------------------------------------------------------ */}
        <section className="section" id="features">
          <div className="container stack stack-lg">
            <header className="section__head section__head--split">
              <div className="stack stack-sm">
                <h2>{t('landing.features.title')}</h2>
                <p className="text-secondary measure">{t('landing.features.subtitle')}</p>
              </div>
              <SegmentedControl
                label={t('landing.audience.label')}
                value={audience}
                options={audiences}
                onChange={setAudience}
              />
            </header>
            <Features
              audience={audience}
              counts={{
                answers: plans.free.student_answers_per_day,
                videos: studentPlan?.limits?.videos ?? 0,
              }}
            />
          </div>
        </section>

        {/* Examples -------------------------------------------------------- */}
        <section className="section section--surface" id="examples">
          <div className="container stack stack-lg">
            <header className="section__head">
              <h2>{t('landing.examples.title')}</h2>
              <p className="text-secondary measure">{t('landing.examples.subtitle')}</p>
            </header>
            <ul className="example-grid">
              {LANDING_EXAMPLES.map((example) => (
                <li key={example.scene}>
                  <Card elevation="raised" plain className="example-card">
                    <ScenePreview
                      scene={example.scene}
                      title={SCENE_TITLES[example.scene]}
                    />
                    <div className="example-card__body">
                      <Badge tone="info">{t(`subject.${example.subject}`)}</Badge>
                      <h3 className="card__title mono example-card__title">
                        {SCENE_TITLES[example.scene]}
                      </h3>
                      <p className="caption">{t('landing.examples.play')}</p>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Prices -------------------------------------------------------- */}
        <section className="section" id="pricing">
          <div className="container stack stack-lg">
            <header className="section__head section__head--split">
              <div className="stack stack-sm">
                <h2>{t('landing.pricing.title')}</h2>
                <p className="text-secondary measure">{t('landing.pricing.subtitle')}</p>
              </div>
              <SegmentedControl
                label={t('landing.audience.label')}
                value={audience}
                options={audiences}
                onChange={setAudience}
              />
            </header>
            <Pricing audience={audience} plans={plans} />
          </div>
        </section>

        {/* Why Kazakh ------------------------------------------------------ */}
        <section className="section section--surface" id="why">
          <div className="container why">
            <div className="stack stack-md">
              <h2>{t('landing.why.title')}</h2>
              <p className="text-secondary">{t('landing.why.body1')}</p>
              <p className="text-secondary">{t('landing.why.body2')}</p>
            </div>
            <dl className="why__stats">
              {[
                { label: 'landing.why.stat1', value: 'landing.why.stat1v' },
                { label: 'landing.why.stat2', value: 'landing.why.stat2v' },
                { label: 'landing.why.stat3', value: 'landing.why.stat3v' },
              ].map((stat) => (
                <div key={stat.label} className="why__stat">
                  <dt className="caption">{t(stat.label as StringKey)}</dt>
                  <dd className="why__stat-value">{t(stat.value as StringKey)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Team ------------------------------------------------------------ */}
        <section className="section" id="team">
          <div className="container stack stack-lg">
            <header className="section__head">
              <h2>{t('landing.team.title')}</h2>
              <p className="text-secondary">{t('landing.team.subtitle')}</p>
            </header>
            <ul className="team-grid">
              {TEAM.map((person) => (
                <li key={person.name}>
                  <Card elevation="raised" className="team-card">
                    <Avatar name={person.name} size="lg" />
                    <div className="stack stack-sm">
                      <div className="row team-card__head">
                        <h3 className="card__title">{person.name}</h3>
                        <Badge tone="accent">{person.title}</Badge>
                      </div>
                      <p className="text-secondary text-sm">
                        {lang === 'kk'
                          ? person.roleKk
                          : lang === 'ru'
                            ? person.roleRu
                            : person.roleEn}
                      </p>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>

            <Card elevation="flat" className="contact">
              <div className="stack stack-sm">
                <h3 className="card__title">{t('landing.contact.title')}</h3>
                <p className="text-secondary text-sm">{t('landing.contact.body')}</p>
              </div>
              <ul className="contact__list">
                <li>
                  <a className="contact__link" href={CONTACT.phoneHref}>
                    <Icon name="phone" size={18} />
                    <span className="stack">
                      <span className="caption">{t('landing.contact.phone')}</span>
                      <span className="contact__value">{CONTACT.phone}</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a className="contact__link" href={CONTACT.emailHref}>
                    <Icon name="mail" size={18} />
                    <span className="stack">
                      <span className="caption">{t('landing.contact.email')}</span>
                      <span className="contact__value">{CONTACT.email}</span>
                    </span>
                  </a>
                </li>
              </ul>
            </Card>
          </div>
        </section>

        {/* Closing CTA ------------------------------------------------------ */}
        <section className="section">
          <div className="container">
            <Card elevation="floating" className="cta">
              <div className="stack stack-sm">
                <h2>{t('landing.cta.title')}</h2>
                <p className="text-secondary">{t('landing.cta.body')}</p>
              </div>
              <LinkButton to="/signup" variant="primary" size="lg" iconAfter="arrowRight">
                {t('common.signUp')}
              </LinkButton>
            </Card>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
