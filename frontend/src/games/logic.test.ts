// Run with `npm test` (Node runs the TypeScript directly).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seededRng } from '../tools/logic.ts'
import {
  BONUSES,
  keptAfter,
  keyStates,
  fiftyFifty,
  leaders,
  letters,
  pull,
  rollBonus,
  scoreGuess,
  TUG_STEPS,
  tugWinner,
} from './logic.ts'

test('Сөзл: Kazakh letters are one letter each', () => {
  assert.deepEqual(letters('өнер'), ['Ө', 'Н', 'Е', 'Р'])
  assert.deepEqual(letters('ҒЫЛЫМ').length, 5)
})

test('Сөзл: right place, wrong place, not there', () => {
  assert.deepEqual(scoreGuess('ӨНЕР', 'ӨНЕР'), ['hit', 'hit', 'hit', 'hit'])
  assert.deepEqual(scoreGuess('РЕНӨ', 'ӨНЕР'), ['near', 'near', 'near', 'near'])
  assert.deepEqual(scoreGuess('ӘЛЕМ', 'ӨНЕР'), ['miss', 'miss', 'hit', 'miss'])
})

test('Сөзл: a repeated letter lights only as many as the answer has', () => {
  // ЖАСУША has two А; ААААА... has five - only two may light.
  assert.deepEqual(scoreGuess('АААААА', 'ЖАСУША'), ['miss', 'hit', 'miss', 'miss', 'miss', 'hit'])
  // One С in the answer: the first С of the guess is near, the second is not.
  assert.deepEqual(scoreGuess('ССАЛАТ', 'ЖАСУША'), ['near', 'miss', 'near', 'miss', 'near', 'miss'])
})

test('Сөзл: a key keeps its best colour', () => {
  const keys = keyStates(['РЕНӨ', 'ӨНЕР'], 'ӨНЕР')
  assert.equal(keys.get('Ө'), 'hit')
  assert.equal(keys.get('Р'), 'hit')
  const partial = keyStates(['ӘЛЕМ'], 'ӨНЕР')
  assert.equal(partial.get('Е'), 'hit')
  assert.equal(partial.get('Ә'), 'miss')
})

test('Миллионер: the safe steps are kept', () => {
  assert.equal(keptAfter(0), 0)
  assert.equal(keptAfter(4), 0)
  assert.equal(keptAfter(5), 1000)
  assert.equal(keptAfter(9), 1000)
  assert.equal(keptAfter(10), 32000)
})

test('Миллионер: 50/50 takes two wrong options and never the right one', () => {
  for (let seed = 1; seed < 50; seed++) {
    const gone = fiftyFifty(4, 2, seededRng(seed))
    assert.equal(gone.length, 2)
    assert.ok(!gone.includes(2))
    assert.equal(new Set(gone).size, 2)
  }
})

test('Қамал: the same chances for everyone, and they add up', () => {
  assert.equal(BONUSES.reduce((sum, b) => sum + b.weight, 0), 100)
  const seen = new Map<string, number>()
  const rng = seededRng(7)
  for (let i = 0; i < 5000; i++) {
    const { bonus } = rollBonus(rng)
    seen.set(bonus, (seen.get(bonus) ?? 0) + 1)
  }
  // Roughly the weights: nothing is impossible, nothing dominates.
  assert.ok((seen.get('none') ?? 0) > 3200 && (seen.get('none') ?? 0) < 3800)
  assert.ok((seen.get('storm') ?? 0) > 100)
})

test('Арқан тарту: the flag stops at a line', () => {
  let position = 0
  for (let i = 0; i < TUG_STEPS - 1; i++) position = pull(position, 1)
  assert.equal(tugWinner(position), null)
  position = pull(position, 1)
  assert.equal(tugWinner(position), 1)
  assert.equal(pull(position, 1), TUG_STEPS)
  assert.equal(tugWinner(pull(pull(0, 0), 0)), null)
})

test('leaders: ties and nobody', () => {
  assert.deepEqual(leaders([0, 0, 0]), [])
  assert.deepEqual(leaders([3, 5, 5]), [1, 2])
})
