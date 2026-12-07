// Run with `npm test` (Node runs the TypeScript directly).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  formatClock,
  groupSizes,
  pairCounts,
  parseClock,
  pickNext,
  repeatedPairs,
  segmentAt,
  seededRng,
  shuffle,
  splitIntoGroups,
  watchLoud,
  wheelTarget,
  QUIET_WATCH,
} from './logic.ts'

const CLASS = Array.from({ length: 25 }, (_, i) => `s${i + 1}`)

test('group sizes: n groups, as even as can be', () => {
  assert.deepEqual(groupSizes(25, 'count', 4), [7, 6, 6, 6])
  assert.deepEqual(groupSizes(3, 'count', 5), [1, 1, 1])
})

test('group sizes: groups of k spread the remainder, no group of one', () => {
  assert.deepEqual(groupSizes(25, 'size', 4), [5, 4, 4, 4, 4, 4])
  assert.deepEqual(groupSizes(3, 'size', 4), [3])
  assert.deepEqual(groupSizes(0, 'size', 4), [])
})

test('everyone is in exactly one group', () => {
  const groups = splitIntoGroups(CLASS, 'size', 4, [], seededRng(7))
  const all = groups.flat().sort()
  assert.deepEqual(all, [...CLASS].sort())
  assert.deepEqual(groups.map((g) => g.length).sort(), [4, 4, 4, 4, 4, 5])
})

test('those together last time are mostly kept apart', () => {
  const rng = seededRng(42)
  const last = splitIntoGroups(CLASS, 'count', 5, [], rng)
  const history = [last]
  const counts = pairCounts(history)

  let chance = 0
  let ours = 0
  for (let i = 0; i < 20; i++) {
    chance += repeatedPairs(splitIntoGroups(CLASS, 'count', 5, [], rng), counts)
    ours += repeatedPairs(splitIntoGroups(CLASS, 'count', 5, history, rng), counts)
  }
  // By chance about a fifth of the pairs meet again; avoiding them gets
  // nearly none.
  assert.ok(ours < chance / 4, `repeated ${ours} against ${chance} by chance`)
})

test('the picker asks everyone once before anyone twice', () => {
  const rng = seededRng(3)
  const present = ['a', 'b', 'c', 'd']
  let asked: string[] = []
  const seen: string[] = []
  for (let i = 0; i < 4; i++) {
    const next = pickNext(present, asked, rng)
    assert.equal(next.fresh, false)
    seen.push(next.id!)
    asked = next.asked
  }
  assert.deepEqual([...seen].sort(), present)
  const fifth = pickNext(present, asked, rng)
  assert.equal(fifth.fresh, true)
  assert.deepEqual(fifth.asked, [fifth.id])
})

test('the picker skips someone who has gone away since', () => {
  const next = pickNext(['a', 'b'], ['a', 'c'], seededRng(1))
  assert.equal(next.id, 'b')
})

test('nobody here, nobody picked', () => {
  assert.equal(pickNext([], [], seededRng(1)).id, null)
})

test('the wheel stops inside the segment it was sent to', () => {
  const rng = seededRng(11)
  let angle = 0
  for (const count of [2, 3, 7, 12, 30]) {
    for (let index = 0; index < count; index++) {
      const target = wheelTarget(angle, index, count, 5, rng())
      assert.ok(target > angle)
      assert.equal(segmentAt(target, count), index, `count ${count} index ${index}`)
      angle = target
    }
  }
})

test('shuffle keeps every item', () => {
  assert.deepEqual(shuffle(CLASS, seededRng(5)).sort(), [...CLASS].sort())
})

test('clock', () => {
  assert.equal(formatClock(75), '1:15')
  assert.equal(formatClock(5), '0:05')
  assert.equal(formatClock(3723), '1:02:03')
  assert.equal(parseClock('5'), 300)
  assert.equal(parseClock('5:30'), 330)
  assert.equal(parseClock('1:05:00'), 3900)
  assert.equal(parseClock('5:75'), null)
  assert.equal(parseClock('abc'), null)
})

test('the quiet meter does not flicker at the line', () => {
  let watch = QUIET_WATCH
  // A blip over the line is not yet "loud".
  watch = watchLoud(watch, 70, 60, 0)
  watch = watchLoud(watch, 50, 60, 100)
  watch = watchLoud(watch, 70, 60, 200)
  assert.equal(watch.loud, false)
  // Staying over it is.
  watch = watchLoud(watch, 70, 60, 600)
  assert.equal(watch.loud, true)
  assert.equal(watch.loudAt, 600)
  // Just under the line, or briefly well under it, keeps it loud.
  watch = watchLoud(watch, 55, 60, 700)
  watch = watchLoud(watch, 55, 60, 3000)
  watch = watchLoud(watch, 30, 60, 3100)
  watch = watchLoud(watch, 70, 60, 3500)
  watch = watchLoud(watch, 30, 60, 3600)
  assert.equal(watch.loud, true)
  // A second clearly under it is quiet again.
  watch = watchLoud(watch, 30, 60, 4600)
  assert.deepEqual(watch, QUIET_WATCH)
})
