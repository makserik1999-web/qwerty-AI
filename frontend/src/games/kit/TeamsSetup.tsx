import { useEffect, useState } from 'react'
import { Button, SegmentedControl, Stepper } from '../../components/ui'
import { useClassroom } from '../../classroom/context'
import { useI18n } from '../../lib/i18n'
import { play } from '../../tools/kit/sound'
import { teamColor } from '../../tools/kit/Scoreboard'
import { splitIntoGroups } from '../../tools/logic'
import type { GameTeam } from './stage'

type Source = 'class' | 'plain'

/**
 * The teams a game is played by. From the class picked at the top - today's
 * students split the way «Топқа бөлу» splits, keeping apart who was together
 * lately - or just named teams, when the class is not set up or not wanted.
 *
 * The names stay on this screen: they label teams and knights, nothing more.
 */
export function TeamsSetup({
  range,
  teams,
  onChange,
}: {
  range: [number, number]
  teams: GameTeam[]
  onChange: (teams: GameTeam[]) => void
}) {
  const { t } = useI18n()
  const { selected, present } = useClassroom()
  const [source, setSource] = useState<Source>('class')
  const [min, max] = range
  const count = Math.max(min, Math.min(max, teams.length || min))
  const canSplit = present.length >= count

  function build(n: number, from: Source): GameTeam[] {
    const name = (i: number) => t('groups.name', { n: i + 1 })
    if (from === 'class' && present.length >= n) {
      const names = new Map(present.map((s) => [s.id, s.name]))
      const groups = splitIntoGroups(present.map((s) => s.id), 'count', n, selected?.recentGroups ?? [])
      return groups.map((ids, i) => ({ name: name(i), members: ids.map((id) => names.get(id) ?? '') }))
    }
    return Array.from({ length: n }, (_, i) => ({ name: name(i), members: [] }))
  }

  // First time, and whenever the class or who is here changes.
  useEffect(() => {
    onChange(build(count, source))
    // Rebuilt on the class, not on every render of the parent.
  }, [selected?.id, present.length])

  function setCount(n: number) {
    onChange(build(n, source))
  }

  function setFrom(next: Source) {
    setSource(next)
    onChange(build(count, next))
  }

  function rename(index: number, name: string) {
    onChange(teams.map((team, i) => (i === index ? { ...team, name } : team)))
  }

  return (
    <section className="teams-setup stack">
      <div className="row row-wrap teams-setup__bar">
        <h2 className="teams-setup__title">{t('games.teams')}</h2>
        {min !== max ? (
          <Stepper
            value={count}
            min={min}
            max={max}
            onChange={setCount}
            label={t('games.teamCount')}
            decreaseLabel={t('common.less')}
            increaseLabel={t('common.more')}
          />
        ) : null}
        <SegmentedControl<Source>
          label={t('games.teamsFrom')}
          value={source}
          onChange={setFrom}
          options={[
            { value: 'class', label: t('games.teamsFromClass') },
            { value: 'plain', label: t('games.teamsPlain') },
          ]}
        />
        {source === 'class' && canSplit ? (
          <Button
            size="sm"
            icon="shuffle"
            onClick={() => {
              play('roll')
              onChange(build(count, 'class'))
            }}
          >
            {t('groups.again')}
          </Button>
        ) : null}
      </div>
      {source === 'class' && !canSplit ? (
        <p className="caption">{selected ? t('games.teamsTooFew') : t('games.teamsNoClass')}</p>
      ) : null}
      <ul className="teams-setup__list">
        {teams.map((team, index) => (
          <li key={index} className="teams-setup__team" style={{ '--team': teamColor(index) } as React.CSSProperties}>
            <input
              className="teams-setup__name"
              value={team.name}
              maxLength={24}
              aria-label={t('score.teamName', { n: index + 1 })}
              onChange={(event) => rename(index, event.target.value)}
            />
            {team.members.length ? (
              <p className="teams-setup__members">{team.members.join(', ')}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
