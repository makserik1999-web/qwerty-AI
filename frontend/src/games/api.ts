/**
 * Saved games and making new ones. The content is the model's, checked by
 * the server; the teams are made on this screen from the class list, which
 * is never sent with a game.
 */
import { request } from '../lib/api'
import { BACKGROUND, waitForJob } from '../lib/jobs'

export type GameKind = 'race' | 'millionaire' | 'jeopardy' | 'wordle' | 'taboo' | 'pictionary' | 'tug' | 'castle'

export interface Question {
  text: string
  options: string[]
  correct: number
  explanation: string
}

export interface QuestionsContent {
  questions: Question[]
}

export interface JeopardyContent {
  categories: { name: string; clues: { q: string; a: string }[] }[]
}

export interface WordleContent {
  words: { word: string; hint: string }[]
}

export interface TabooContent {
  cards: { term: string; banned: string[] }[]
}

export interface PictionaryContent {
  words: string[]
}

export interface ContentOf {
  race: QuestionsContent
  tug: QuestionsContent
  castle: QuestionsContent
  millionaire: QuestionsContent
  jeopardy: JeopardyContent
  wordle: WordleContent
  taboo: TabooContent
  pictionary: PictionaryContent
}

export type AnyContent = ContentOf[GameKind]

export interface GameSummary {
  id: string
  kind: GameKind
  title: string
  topic: string
  subject: string
  grade: number
  lang: string
  size: number
  createdAt: string | null
  lastPlayedAt: string | null
}

export interface Game extends GameSummary {
  content: AnyContent
}

export interface Allowance {
  plan: 'free' | 'trial' | 'ustaz'
  limit: number
  used: number
  left: number
  windowDays: number
  nextAt: string | null
}

export interface GenerateInput {
  kind: GameKind
  topic: string
  subject: string
  grade: number
  lang: string
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

export function listGames(): Promise<{ games: GameSummary[]; allowance: Allowance }> {
  return request('/games')
}

/** A new game: a background job polled to the end, past Cloudflare's 100 s. */
export async function generateGame(input: GenerateInput): Promise<Game> {
  const answer = await request<Game | { job_id: string }>('/games/generate', {
    ...json('POST', input),
    // Headers given here replace request()'s own, so the type goes in too.
    headers: { ...BACKGROUND, Accept: 'application/json', 'Content-Type': 'application/json' },
  })
  if (!('job_id' in answer)) return answer
  return waitForJob(answer.job_id, (job) => (job as { game?: Game | null }).game)
}

export function getGame(id: string): Promise<Game> {
  return request(`/games/${encodeURIComponent(id)}`)
}

export function updateGame(id: string, fields: { title?: string; content?: AnyContent }): Promise<Game> {
  return request(`/games/${encodeURIComponent(id)}`, json('PUT', fields))
}

export function markPlayed(id: string): Promise<{ ok: boolean }> {
  return request(`/games/${encodeURIComponent(id)}/played`, json('POST'))
}

export function deleteGame(id: string): Promise<{ ok: boolean }> {
  return request(`/games/${encodeURIComponent(id)}`, json('DELETE'))
}
