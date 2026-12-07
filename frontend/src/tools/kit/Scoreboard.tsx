import { useI18n } from '../../lib/i18n'
import { play } from './sound'

/**
 * Teams and their points, big enough to read from the back row. Used by the
 * scoreboard tool and by every game; the owner keeps the state, so a game can
 * add points itself and the teacher can still correct them by hand.
 */

export interface Team {
  name: string
  points: number
}

export const TEAM_COLORS = ['#197BE6', '#8B7CF6', '#E0A21B', '#1FA67A', '#E2564D', '#2A96DB']

export function teamColor(index: number): string {
  return TEAM_COLORS[index % TEAM_COLORS.length]
}

export function newTeams(count: number, name: (n: number) => string): Team[] {
  return Array.from({ length: count }, (_, i) => ({ name: name(i + 1), points: 0 }))
}

export function Scoreboard({
  teams,
  onChange,
  editable = true,
  steps = [1, 5],
  highlight,
}: {
  teams: Team[]
  onChange?: (teams: Team[]) => void
  /** Names can be typed over and points corrected. */
  editable?: boolean
  steps?: number[]
  /** A team to point at: whose turn it is. */
  highlight?: number
}) {
  const { t } = useI18n()
  const best = Math.max(...teams.map((team) => team.points))
  const leaders = teams.filter((team) => team.points === best).length

  function add(index: number, delta: number) {
    if (!onChange) return
    if (delta > 0) play('success')
    else play('click')
    onChange(teams.map((team, i) => (i === index ? { ...team, points: team.points + delta } : team)))
  }

  function rename(index: number, name: string) {
    onChange?.(teams.map((team, i) => (i === index ? { ...team, name } : team)))
  }

  return (
    <ul className="scoreboard" style={{ '--teams': teams.length } as React.CSSProperties}>
      {teams.map((team, index) => {
        const leading = best > 0 && team.points === best && leaders < teams.length
        return (
          <li
            key={index}
            className={['scoreboard__team', leading && 'is-leading', highlight === index && 'is-turn']
              .filter(Boolean)
              .join(' ')}
            style={{ '--team': teamColor(index) } as React.CSSProperties}
          >
            {editable && onChange ? (
              <input
                className="scoreboard__name"
                value={team.name}
                maxLength={24}
                aria-label={t('score.teamName', { n: index + 1 })}
                onChange={(event) => rename(index, event.target.value)}
              />
            ) : (
              <span className="scoreboard__name">{team.name}</span>
            )}
            <output className="scoreboard__points" aria-live="polite">
              {team.points}
            </output>
            {editable && onChange ? (
              <div className="scoreboard__buttons">
                <button
                  type="button"
                  className="scoreboard__btn"
                  aria-label={t('score.minus', { name: team.name })}
                  onClick={() => add(index, -1)}
                >
                  −1
                </button>
                {steps.map((step) => (
                  <button
                    key={step}
                    type="button"
                    className="scoreboard__btn scoreboard__btn--plus"
                    aria-label={t('score.plus', { n: step, name: team.name })}
                    onClick={() => add(index, step)}
                  >
                    +{step}
                  </button>
                ))}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/* The scoreboard tool's teams live under this key; "Табло" in the groups
   tool writes them there before opening it. */
export const SCORE_KEY = 'akron.score.v1'

export function saveScoreTeams(names: string[]) {
  try {
    window.localStorage.setItem(SCORE_KEY, JSON.stringify(names.map((name) => ({ name, points: 0 }))))
  } catch {
    /* the scoreboard starts with its own teams */
  }
}
