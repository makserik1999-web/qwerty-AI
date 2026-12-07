/**
 * The tools' arithmetic, without React or the browser: groups, the picker
 * without repeats, where the wheel stops, how time is shown. Kept apart so it
 * can be tested on its own (logic.test.ts) and reused by the games.
 *
 * No imports: the tests run this file directly under Node.
 */

/** A number in [0, 1). The real one comes from crypto; tests pass their own. */
export type Rng = () => number

/** Fair randomness from the browser's crypto source, not Math.random. */
export const cryptoRng: Rng = () => {
  const buffer = new Uint32Array(1)
  crypto.getRandomValues(buffer)
  return buffer[0] / 2 ** 32
}

/** A deterministic sequence for tests: the same seed, the same numbers. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0 || 1
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 2 ** 32
  }
}

export function randomInt(max: number, rng: Rng = cryptoRng): number {
  return Math.floor(rng() * max)
}

export function shuffle<T>(items: readonly T[], rng: Rng = cryptoRng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, rng)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/* ------------------------------------------------------------------ groups */

export type SplitMode = 'count' | 'size'

/**
 * How many in each group. "count": n groups as even as can be. "size": groups
 * of k, the remainder spread over them (25 by 4 is five 4s and one 5, not a
 * group of one).
 */
export function groupSizes(total: number, mode: SplitMode, n: number): number[] {
  if (total <= 0) return []
  const groups =
    mode === 'count'
      ? Math.max(1, Math.min(n, total))
      : Math.max(1, Math.floor(total / Math.max(1, n)))
  const base = Math.floor(total / groups)
  const extra = total % groups
  return Array.from({ length: groups }, (_, i) => base + (i < extra ? 1 : 0))
}

/** How often each pair was together in the splits remembered. */
export function pairCounts(history: readonly (readonly (readonly string[])[])[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const split of history) {
    for (const group of split) {
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          const key = pairKey(group[i], group[j])
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    }
  }
  return counts
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/** The number of pairs in `groups` that were together before. */
export function repeatedPairs(groups: readonly (readonly string[])[], counts: Map<string, number>): number {
  let total = 0
  for (const group of groups) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) total += counts.get(pairKey(group[i], group[j])) ?? 0
    }
  }
  return total
}

/**
 * Split the class into groups, trying not to put together again those who
 * were together in the splits remembered.
 *
 * Random first, then improved: each student goes, in a random order, to the
 * open group where they have met the fewest; then swaps between groups are
 * tried and kept when they lower the count. It does not promise no repeats -
 * with five groups out of a class of twenty-five that is not always possible -
 * only far fewer than chance would give.
 */
export function splitIntoGroups(
  ids: readonly string[],
  mode: SplitMode,
  n: number,
  history: readonly (readonly (readonly string[])[])[] = [],
  rng: Rng = cryptoRng,
): string[][] {
  const sizes = groupSizes(ids.length, mode, n)
  const counts = pairCounts(history)
  const groups: string[][] = sizes.map(() => [])
  const cost = (id: string, group: readonly string[]) =>
    group.reduce((sum, other) => sum + (counts.get(pairKey(id, other)) ?? 0), 0)

  for (const id of shuffle(ids, rng)) {
    let best: number[] = []
    let bestCost = Infinity
    groups.forEach((group, index) => {
      if (group.length >= sizes[index]) return
      const c = cost(id, group)
      if (c < bestCost) {
        bestCost = c
        best = [index]
      } else if (c === bestCost) best.push(index)
    })
    groups[best[randomInt(best.length, rng)]].push(id)
  }

  if (counts.size && groups.length > 1) {
    for (let step = 0; step < 400; step++) {
      const g1 = randomInt(groups.length, rng)
      const g2 = randomInt(groups.length, rng)
      if (g1 === g2 || !groups[g1].length || !groups[g2].length) continue
      const i1 = randomInt(groups[g1].length, rng)
      const i2 = randomInt(groups[g2].length, rng)
      const a = groups[g1][i1]
      const b = groups[g2][i2]
      const restA = groups[g1].filter((_, i) => i !== i1)
      const restB = groups[g2].filter((_, i) => i !== i2)
      const before = cost(a, restA) + cost(b, restB)
      const after = cost(b, restA) + cost(a, restB)
      if (after < before) {
        groups[g1][i1] = b
        groups[g2][i2] = a
      }
    }
  }
  return groups
}

/* ------------------------------------------------------------------ picker */

/**
 * The next student to ask, from those not asked yet in this round. When
 * everyone has been asked, a new round begins (`fresh` says so).
 */
export function pickNext(
  present: readonly string[],
  asked: readonly string[],
  rng: Rng = cryptoRng,
): { id: string | null; asked: string[]; fresh: boolean } {
  if (!present.length) return { id: null, asked: [...asked], fresh: false }
  const here = new Set(present)
  const done = asked.filter((id) => here.has(id))
  let left = present.filter((id) => !done.includes(id))
  let fresh = false
  let round = done
  if (!left.length) {
    left = [...present]
    round = []
    fresh = true
  }
  const id = left[randomInt(left.length, rng)]
  return { id, asked: [...round, id], fresh }
}

/* ------------------------------------------------------------------- wheel */

/**
 * Where the wheel ends: `index` of `count` segments under the pointer at the
 * top, after `turns` whole turns, landing somewhere inside the segment (not on
 * its edge, where a pixel decides). Angles in degrees, clockwise.
 */
export function wheelTarget(
  current: number,
  index: number,
  count: number,
  turns: number,
  within: number,
): number {
  const slice = 360 / count
  // Segment i spans [i*slice, (i+1)*slice) from the top, clockwise; turning
  // the wheel by r brings the point at angle (360 - r) under the pointer.
  const inside = (0.15 + 0.7 * within) * slice
  const wanted = (360 - (index * slice + inside)) % 360
  const base = current - (current % 360)
  let target = base + turns * 360 + wanted
  if (target <= current) target += 360
  return target
}

/** Which segment is under the pointer when the wheel is turned by `angle`. */
export function segmentAt(angle: number, count: number): number {
  const slice = 360 / count
  const pointer = (((360 - (angle % 360)) % 360) + 360) % 360
  return Math.min(count - 1, Math.floor(pointer / slice))
}

/** The wheel's slowing down: fast at first, gently to rest. */
export function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4)
}

/* -------------------------------------------------------------------- time */

/** 75 seconds as "1:15", an hour and more as "1:02:03". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const two = (v: number) => String(v).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`
}

/** "5", "5:30", "1:05:00" or "90s" typed by a teacher, in seconds; null if not a time. */
export function parseClock(text: string): number | null {
  const value = text.trim()
  if (!value) return null
  if (/^\d+$/.test(value)) return Number(value) * 60
  const parts = value.split(':')
  if (parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null
  const nums = parts.map(Number)
  if (nums.slice(1).some((v) => v >= 60)) return null
  return nums.reduce((sum, v) => sum * 60 + v, 0)
}

/** The quiet meter's verdict, and since when the level has pushed against it. */
export interface LoudWatch {
  loud: boolean
  /** When the level first crossed toward the other verdict; null if it has not. */
  crossing: number | null
  /** When the room turned loud; null while it is quiet. */
  loudAt: number | null
}

export const QUIET_WATCH: LoudWatch = { loud: false, crossing: null, loudAt: null }
export const LOUD_AFTER_MS = 300
export const QUIET_AFTER_MS = 1000
/** Back to quiet only once the level is this far under the line. */
export const QUIET_BELOW = 0.85

/**
 * The verdict with some give: a room hovering at the line would otherwise
 * flash "loud / quiet" several times a second. Loud once the level has stayed
 * over the line for a moment; quiet again once it has stayed clearly under it
 * for a second.
 */
export function watchLoud(watch: LoudWatch, level: number, limit: number, now: number): LoudWatch {
  const pushing = watch.loud ? level < limit * QUIET_BELOW : level >= limit
  if (!pushing) return watch.crossing === null ? watch : { ...watch, crossing: null }
  const crossing = watch.crossing ?? now
  if (now - crossing < (watch.loud ? QUIET_AFTER_MS : LOUD_AFTER_MS)) {
    return crossing === watch.crossing ? watch : { ...watch, crossing }
  }
  return watch.loud ? QUIET_WATCH : { loud: true, crossing: null, loudAt: now }
}
