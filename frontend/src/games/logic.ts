/**
 * The games' rules, without React, Phaser or the browser - tested on their
 * own in logic.test.ts.
 *
 * Imports only the tools' arithmetic, which has no imports either: the tests
 * run these files directly under Node.
 */
import { cryptoRng, randomInt, shuffle, type Rng } from '../tools/logic.ts'

/* ------------------------------------------------------------------ Сөзл */

export type LetterState = 'hit' | 'near' | 'miss'

/** Letters as the player sees them: one per character, upper case. */
export function letters(word: string): string[] {
  return Array.from(word.normalize('NFC').toLocaleUpperCase('kk'))
}

/**
 * Wordle's colours for one guess. Right letter in the right place first; then
 * each remaining letter of the answer can light one "near" - so a guess with
 * two А against an answer with one shows one of them, not both.
 */
export function scoreGuess(guess: string, answer: string): LetterState[] {
  const g = letters(guess)
  const a = letters(answer)
  const result: LetterState[] = g.map(() => 'miss')
  const left = new Map<string, number>()
  g.forEach((ch, i) => {
    if (a[i] === ch) result[i] = 'hit'
    else left.set(a[i], (left.get(a[i]) ?? 0) + 1)
  })
  g.forEach((ch, i) => {
    if (result[i] === 'hit') return
    const n = left.get(ch) ?? 0
    if (n > 0) {
      result[i] = 'near'
      left.set(ch, n - 1)
    }
  })
  return result
}

const RANK: Record<LetterState, number> = { miss: 0, near: 1, hit: 2 }

/** The on-screen keyboard's colours: each key at the best it has been. */
export function keyStates(guesses: string[], answer: string): Map<string, LetterState> {
  const keys = new Map<string, LetterState>()
  for (const guess of guesses) {
    const scored = scoreGuess(guess, answer)
    letters(guess).forEach((ch, i) => {
      const was = keys.get(ch)
      if (!was || RANK[scored[i]] > RANK[was]) keys.set(ch, scored[i])
    })
  }
  return keys
}

/** Rows of the on-screen keyboard. The Kazakh letters get a row of their own. */
export const KEYBOARD: Record<'kk' | 'ru', string[][]> = {
  kk: [
    ['Ә', 'І', 'Ң', 'Ғ', 'Ү', 'Ұ', 'Қ', 'Ө', 'Һ'],
    ['Й', 'Ц', 'У', 'К', 'Е', 'Н', 'Г', 'Ш', 'Щ', 'З', 'Х', 'Ъ'],
    ['Ф', 'Ы', 'В', 'А', 'П', 'Р', 'О', 'Л', 'Д', 'Ж', 'Э'],
    ['Я', 'Ч', 'С', 'М', 'И', 'Т', 'Ь', 'Б', 'Ю', 'Ё'],
  ],
  ru: [
    ['Й', 'Ц', 'У', 'К', 'Е', 'Н', 'Г', 'Ш', 'Щ', 'З', 'Х', 'Ъ'],
    ['Ф', 'Ы', 'В', 'А', 'П', 'Р', 'О', 'Л', 'Д', 'Ж', 'Э'],
    ['Я', 'Ч', 'С', 'М', 'И', 'Т', 'Ь', 'Б', 'Ю', 'Ё'],
  ],
}

export const WORDLE_TRIES = 6

/* ------------------------------------------------------------ Миллионер */

/** What each step is worth, and the two that are kept when a later one is lost. */
export const LADDER = [100, 200, 300, 500, 1000, 2000, 4000, 8000, 16000, 32000]
export const SAFE_STEPS = [5, 10]

/** What is kept after `answered` right answers and then a wrong one. */
export function keptAfter(answered: number): number {
  const safe = SAFE_STEPS.filter((step) => step <= answered)
  return safe.length ? LADDER[safe[safe.length - 1] - 1] : 0
}

/** «50/50»: two wrong options to take away, chosen at random. */
export function fiftyFifty(count: number, correct: number, rng: Rng = cryptoRng): number[] {
  const wrong = Array.from({ length: count }, (_, i) => i).filter((i) => i !== correct)
  return shuffle(wrong, rng).slice(0, Math.max(0, count - 2))
}

/* ---------------------------------------------------------------- Қамал */

export type Bonus = 'none' | 'double' | 'fire' | 'storm'

/**
 * Bonuses fall at random, with the same chances for every hit of every team:
 * nothing can be bought, saved up or levelled, so a team behind can still
 * turn it round on luck. Weights out of 100.
 */
export const BONUSES: { bonus: Bonus; weight: number; damage: number }[] = [
  { bonus: 'none', weight: 70, damage: 10 },
  { bonus: 'double', weight: 14, damage: 20 },
  { bonus: 'fire', weight: 12, damage: 15 },
  { bonus: 'storm', weight: 4, damage: 30 },
]
export const CASTLE_HP = 100

export function rollBonus(rng: Rng = cryptoRng): { bonus: Bonus; damage: number } {
  let roll = rng() * 100
  for (const entry of BONUSES) {
    if (roll < entry.weight) return { bonus: entry.bonus, damage: entry.damage }
    roll -= entry.weight
  }
  const last = BONUSES[0]
  return { bonus: last.bonus, damage: last.damage }
}

/* --------------------------------------------------------- Арқан тарту */

/** Steps from the middle to a team's line. */
export const TUG_STEPS = 5

/** Team 0 pulls to the left (negative), team 1 to the right. */
export function pull(position: number, team: 0 | 1): number {
  const next = position + (team === 0 ? -1 : 1)
  return Math.max(-TUG_STEPS, Math.min(TUG_STEPS, next))
}

/** The team whose line the flag has reached, or null. */
export function tugWinner(position: number): 0 | 1 | null {
  if (position <= -TUG_STEPS) return 0
  if (position >= TUG_STEPS) return 1
  return null
}

/* ---------------------------------------------------------------- shared */

/** Whose turn it is, round and round. */
export function nextTurn(current: number, teams: number): number {
  return teams > 0 ? (current + 1) % teams : 0
}

/** The team or teams with the most points; [] when nobody has any. */
export function leaders(points: number[]): number[] {
  const best = Math.max(0, ...points)
  if (best === 0) return []
  return points.flatMap((p, i) => (p === best ? [i] : []))
}

/** A deck in a fresh random order, as indices. */
export function deck(size: number, rng: Rng = cryptoRng): number[] {
  return shuffle(Array.from({ length: size }, (_, i) => i), rng)
}

export { randomInt }
