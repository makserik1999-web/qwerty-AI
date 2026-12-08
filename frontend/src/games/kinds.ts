import type { IconName } from '../components/ui'
import type { StringKey } from '../lib/strings'
import { SUBJECTS } from '../lib/mockData'
import type { GameKind } from './api'

export interface KindInfo {
  id: GameKind
  icon: IconName
  title: StringKey
  body: StringKey
  /** How many teams it is played by; [1, 1] is the class as one. */
  teams: [number, number]
}

/** In the order the brief gives them - and the order of the tiles. */
export const KINDS: KindInfo[] = [
  { id: 'race', icon: 'clock', title: 'game.race', body: 'game.race.body', teams: [2, 4] },
  { id: 'millionaire', icon: 'crown', title: 'game.millionaire', body: 'game.millionaire.body', teams: [1, 1] },
  { id: 'jeopardy', icon: 'grid', title: 'game.jeopardy', body: 'game.jeopardy.body', teams: [2, 4] },
  { id: 'wordle', icon: 'letters', title: 'game.wordle', body: 'game.wordle.body', teams: [1, 1] },
  { id: 'taboo', icon: 'ban', title: 'game.taboo', body: 'game.taboo.body', teams: [2, 4] },
  { id: 'pictionary', icon: 'brush', title: 'game.pictionary', body: 'game.pictionary.body', teams: [2, 4] },
  { id: 'tug', icon: 'rope', title: 'game.tug', body: 'game.tug.body', teams: [2, 2] },
  { id: 'castle', icon: 'castle', title: 'game.castle', body: 'game.castle.body', teams: [2, 2] },
]

export function kindInfo(kind: GameKind): KindInfo {
  return KINDS.find((k) => k.id === kind) ?? KINDS[0]
}

/** The games' subjects: the documents' six and the ones a game suits as well. */
export const GAME_SUBJECTS = [
  ...SUBJECTS,
  'kazakh',
  'russian',
  'english',
  'literature',
  'history',
  'geography',
  'other',
] as const

export type GameSubject = (typeof GAME_SUBJECTS)[number]

export function subjectLabel(subject: string): StringKey {
  return ((SUBJECTS as readonly string[]).includes(subject) ? `subject.${subject}` : `games.subject.${subject}`) as StringKey
}

export const GAME_GRADES = Array.from({ length: 11 }, (_, i) => i + 1)
