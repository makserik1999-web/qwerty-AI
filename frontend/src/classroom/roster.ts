/**
 * A class list pasted from Excel or WhatsApp, turned into «Аты Т.».
 *
 * Only the first name and one letter of the surname are kept: no full names,
 * no dates of birth, no ИИН - whatever else the row had. The server applies
 * the same rule again (backend/app/services/roster.py), so this is what the
 * teacher sees before saving, not the only line of defence.
 *
 * Kazakh school lists put the surname first ("Ахметов Нұрлан"), so the order
 * is the teacher's choice; a word that is already an initial ("Нұрлан А.") is
 * the surname's, whichever order is chosen - which is also how a saved list,
 * put back into the box to edit, comes out unchanged.
 *
 * No imports: the tests run this file directly under Node.
 */

export type NameOrder = 'surname-first' | 'name-first'

export const MAX_STUDENTS = 45
export const NAME_MAX = 40

export interface ParsedRoster {
  /** What will be stored, in the pasted order. */
  names: string[]
  /** Names that occur more than once - two «Айгүл С.» need telling apart. */
  duplicates: string[]
  /** Rows past the class limit, not taken. */
  overflow: number
}

// A word: letters, joined by a hyphen or apostrophe, perhaps ending in a dot.
const WORD = /\p{L}+(?:[-'’]\p{L}+)*\.?/gu
// A column header row from a spreadsheet: every word is one of these.
const HEADER =
  /^(аты|аты-жөні|жөні|тегі|әкесінің|оқушы|оқушылар|оқушының|туған|күні|жсн|сынып|жынысы|фио|ф\.?и\.?о\.?|фамилия|имя|отчество|ученик|ученики|учащиеся|дата|рождения|иин|класс|пол|телефон|name|surname|student|students|date|birth|of)$/i

function proper(word: string): string {
  const bare = word.replace(/\.$/, '')
  if (!bare) return ''
  const upper = bare === bare.toUpperCase() && bare !== bare.toLowerCase()
  return bare[0].toUpperCase() + (upper ? bare.slice(1).toLowerCase() : bare.slice(1))
}

function isInitial(word: string): boolean {
  return word.replace(/\.$/, '').length === 1
}

/** One row's words, as «Аты Т.», «Аты», or '' when there is no name. */
export function shortName(words: string[], order: NameOrder): string {
  if (!words.length) return ''
  let given: string
  let surname: string | undefined
  const [a, b] = words
  if (b !== undefined && isInitial(a) !== isInitial(b)) {
    // "Нұрлан А." or "А. Нұрлан": the initial is the surname's either way.
    given = isInitial(a) ? b : a
    surname = isInitial(a) ? a : b
  } else if (order === 'surname-first') {
    given = b ?? a
    surname = b === undefined ? undefined : a
  } else {
    given = a
    surname = b
  }
  const first = proper(given)
  if (!first) return ''
  if (!surname) return first.slice(0, NAME_MAX)
  return `${first.slice(0, NAME_MAX - 3)} ${proper(surname)[0]}.`
}

export function parseRoster(text: string, order: NameOrder, max = MAX_STUDENTS): ParsedRoster {
  const names: string[] = []
  let overflow = 0
  for (const line of text.split(/\r?\n/)) {
    const words = line.match(WORD) ?? []
    if (!words.length) continue
    if (words.every((word) => HEADER.test(word))) continue
    const name = shortName(words, order)
    if (!name) continue
    if (names.length >= max) {
      overflow += 1
      continue
    }
    names.push(name)
  }
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const name of names) {
    if (seen.has(name)) duplicates.add(name)
    seen.add(name)
  }
  return { names, duplicates: [...duplicates], overflow }
}

/**
 * The new list with the ids of students who were already in the class, so an
 * edit keeps who is away today and who has been grouped with whom. Matched by
 * name, first unused match first: two «Айгүл С.» keep their two ids.
 */
export function keepIds(
  names: string[],
  existing: { id: string; name: string }[],
): { id?: string; name: string }[] {
  const pool = existing.map((student) => ({ ...student, used: false }))
  return names.map((name) => {
    const match = pool.find((student) => !student.used && student.name === name)
    if (!match) return { name }
    match.used = true
    return { id: match.id, name }
  })
}
