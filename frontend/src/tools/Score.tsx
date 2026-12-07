import { Button, Stepper } from '../components/ui'
import { useI18n } from '../lib/i18n'
import { ToolFrame } from './kit/ToolFrame'
import { SCORE_KEY, Scoreboard, newTeams, type Team } from './kit/Scoreboard'
import { usePersistent } from './kit/screen'

/**
 * Ұпай таблосы: teams and points, on its own or beside any game. Kept in this
 * browser, so a reload mid-quiz loses nobody's points; "Топқа бөлу" can fill it
 * with the groups it made.
 */
export function Score() {
  const { t } = useI18n()
  const teamName = (n: number) => t('score.team', { n })
  const [teams, setTeams] = usePersistent<Team[]>(SCORE_KEY, newTeams(2, teamName))

  function resize(count: number) {
    setTeams((prev) =>
      count > prev.length
        ? [...prev, ...newTeams(count - prev.length, (n) => teamName(prev.length + n))]
        : prev.slice(0, count),
    )
  }

  return (
    <ToolFrame title={t('tool.score')}>
      <div className="stack stack-lg">
        <div className="row row-wrap tool__panel">
          <Stepper
            label={t('score.teams')}
            value={teams.length}
            min={2}
            max={6}
            onChange={resize}
            decreaseLabel={t('common.less')}
            increaseLabel={t('common.more')}
          />
          <Button
            variant="ghost"
            icon="replay"
            onClick={() => setTeams((prev) => prev.map((team) => ({ ...team, points: 0 })))}
          >
            {t('score.reset')}
          </Button>
        </div>
        <Scoreboard teams={teams} onChange={setTeams} />
      </div>
    </ToolFrame>
  )
}
