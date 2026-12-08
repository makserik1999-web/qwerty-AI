import type { ContentOf, GameKind } from '../api'
import type { GameTeam } from '../kit/stage'

export interface GameSettings {
  /** Seconds a question or a turn has. */
  seconds: number
  /** Қамал: minutes the whole game has; 0 is no limit. */
  minutes: number
}

export interface PlayProps<K extends GameKind> {
  content: ContentOf[K]
  teams: GameTeam[]
  settings: GameSettings
  lang: string
  /** Back to the game's setup: teams, settings, content. */
  onExit: () => void
}
