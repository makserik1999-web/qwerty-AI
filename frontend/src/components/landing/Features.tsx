import { useI18n } from '../../lib/i18n'
import type { StringKey } from '../../lib/strings'
import { Icon, type IconName } from '../ui'

export type Audience = 'teacher' | 'student'

interface Feature {
  key: string
  icon: IconName
}

/** Everything a teacher's account does, in the order a teacher meets it:
 *  explaining, preparing the lesson, running it, keeping it. */
const TEACHER: Feature[] = [
  { key: 'video', icon: 'sparkle' },
  { key: 'assessments', icon: 'file' },
  { key: 'plans', icon: 'clipboard' },
  { key: 'quizzes', icon: 'listCheck' },
  { key: 'games', icon: 'gamepad' },
  { key: 'tools', icon: 'grid' },
  { key: 'classes', icon: 'users' },
  { key: 'library', icon: 'book' },
]

const STUDENT: Feature[] = [
  { key: 'written', icon: 'lightbulb' },
  { key: 'ownVideo', icon: 'sparkle' },
  { key: 'showcase', icon: 'video' },
  { key: 'join', icon: 'listCheck' },
]

/**
 * What Akron does, one card a feature: an icon, a name, one sentence. No more -
 * the page is for deciding whether to sign up, and a wall of detail is how it
 * stops being read. The numbers in the student cards come from the server's
 * settings, so the page never promises more than the limits give.
 */
export function Features({
  audience,
  counts,
}: {
  audience: Audience
  counts: { answers: number; videos: number }
}) {
  const { t } = useI18n()
  const list = audience === 'teacher' ? TEACHER : STUDENT
  return (
    <ul className="feature-grid">
      {list.map((feature) => (
        <li key={feature.key} className="feature">
          <span className="feature__icon" aria-hidden="true">
            <Icon name={feature.icon} size={22} />
          </span>
          <h3 className="feature__title">{t(`landing.feature.${audience}.${feature.key}.title` as StringKey)}</h3>
          <p className="text-secondary text-sm">
            {t(`landing.feature.${audience}.${feature.key}.body` as StringKey, counts)}
          </p>
        </li>
      ))}
    </ul>
  )
}
