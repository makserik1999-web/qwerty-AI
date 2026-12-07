import { Link, Navigate, useParams } from 'react-router-dom'
import { Icon, type IconName } from '../../components/ui'
import { TodayCard } from '../../classroom/TodayCard'
import { useI18n } from '../../lib/i18n'
import type { StringKey } from '../../lib/strings'
import { DiceCoin } from '../DiceCoin'
import { Groups } from '../Groups'
import { Noise } from '../Noise'
import { Picker } from '../Picker'
import { Score } from '../Score'
import { Timer } from '../Timer'
import { Wheel } from '../Wheel'
import '../../classroom/classroom.css'
import '../tools.css'

interface ToolDef {
  id: string
  icon: IconName
  title: StringKey
  body: StringKey
  Component: () => JSX.Element
}

const TOOLS: ToolDef[] = [
  { id: 'groups', icon: 'shuffle', title: 'tool.groups', body: 'tool.groups.body', Component: Groups },
  { id: 'picker', icon: 'target', title: 'tool.picker', body: 'tool.picker.body', Component: Picker },
  { id: 'wheel', icon: 'wheel', title: 'tool.wheel', body: 'tool.wheel.body', Component: Wheel },
  { id: 'timer', icon: 'clock', title: 'tool.timer', body: 'tool.timer.body', Component: Timer },
  { id: 'noise', icon: 'mic', title: 'tool.noise', body: 'tool.noise.body', Component: Noise },
  { id: 'dice', icon: 'dice', title: 'tool.dice', body: 'tool.dice.body', Component: DiceCoin },
  { id: 'score', icon: 'trophy', title: 'tool.score', body: 'tool.score.body', Component: Score },
]

/**
 * «Мұғалім құралдары»: the lesson's own tools, free for every teacher.
 *
 * The class picked at the top - and who is away today - is what every tool
 * works with. Each tool is a page of its own, so the browser's back button
 * and a bookmark on the board's browser both work.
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
      <ul className="tool-grid">
        {TOOLS.map((tool) => (
          <li key={tool.id}>
            <Link to={`/app/tools/${tool.id}`} className="tool-tile">
              <span className="tool-tile__icon">
                <Icon name={tool.icon} size={28} />
              </span>
              <span className="tool-tile__title">{t(tool.title)}</span>
              <span className="tool-tile__body">{t(tool.body)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One tool, full width: /app/tools/:tool. */
export function ToolPage() {
  const { tool } = useParams()
  const found = TOOLS.find((item) => item.id === tool)
  if (!found) return <Navigate to="/app/tools" replace />
  const { Component } = found
  return (
    <div className="page page--tool">
      <Component />
    </div>
  )
}
