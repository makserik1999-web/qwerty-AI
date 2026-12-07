// Run with `npm test` (Node runs the TypeScript directly).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keepIds, parseRoster, shortName } from './roster.ts'

const words = (line: string) => line.match(/\p{L}+(?:[-'’]\p{L}+)*\.?/gu) ?? []

test('surname first, as Kazakh school lists are', () => {
  assert.equal(shortName(words('Ахметов Нұрлан'), 'surname-first'), 'Нұрлан А.')
  assert.equal(shortName(words('Ахметов Нұрлан Серікұлы'), 'surname-first'), 'Нұрлан А.')
})

test('first name first', () => {
  assert.equal(shortName(words('Нұрлан Ахметов'), 'name-first'), 'Нұрлан А.')
})

test('an initial is the surname whatever the order', () => {
  for (const order of ['surname-first', 'name-first'] as const) {
    assert.equal(shortName(words('Нұрлан А.'), order), 'Нұрлан А.')
    assert.equal(shortName(words('А. Нұрлан'), order), 'Нұрлан А.')
  }
})

test('one word is a first name', () => {
  assert.equal(shortName(words('Дана'), 'surname-first'), 'Дана')
})

test('capitals and lower case are tidied', () => {
  assert.equal(shortName(words('АХМЕТОВ НҰРЛАН'), 'surname-first'), 'Нұрлан А.')
  assert.equal(shortName(words('ахметов нұрлан'), 'surname-first'), 'Нұрлан А.')
})

test('a pasted spreadsheet: numbers, dates, ИИН and the header go', () => {
  const pasted = [
    '№\tФИО\tДата рождения',
    '1.\tАхметов Нұрлан Серікұлы\t12.05.2012',
    '2)  Серікова   Айгүл\t030512500123',
    '',
    '   ',
    '3 - Ғабитов Әли',
    '45',
  ].join('\r\n')
  const parsed = parseRoster(pasted, 'surname-first')
  assert.deepEqual(parsed.names, ['Нұрлан А.', 'Айгүл С.', 'Әли Ғ.'])
  assert.deepEqual(parsed.duplicates, [])
  assert.equal(parsed.overflow, 0)
})

test('a WhatsApp list with bullets', () => {
  const parsed = parseRoster('- Нұрлан\n• Айгүл\n* Дана', 'surname-first')
  assert.deepEqual(parsed.names, ['Нұрлан', 'Айгүл', 'Дана'])
})

test('two of the same name are kept and pointed out', () => {
  const parsed = parseRoster('Серікова Айгүл\nСапарова Айгүл', 'surname-first')
  assert.deepEqual(parsed.names, ['Айгүл С.', 'Айгүл С.'])
  assert.deepEqual(parsed.duplicates, ['Айгүл С.'])
})

test('rows past the limit are counted, not taken', () => {
  const parsed = parseRoster(Array.from({ length: 50 }, (_, i) => `Оқушы${'а'.repeat(i % 3)} Б`).join('\n'), 'name-first')
  assert.equal(parsed.names.length, 45)
  assert.equal(parsed.overflow, 5)
})

test('a saved list put back into the box comes out the same', () => {
  const saved = ['Нұрлан А.', 'Айгүл С.', 'Дана']
  for (const order of ['surname-first', 'name-first'] as const) {
    assert.deepEqual(parseRoster(saved.join('\n'), order).names, saved)
  }
})

test('ids stay with the names, two namesakes keep two ids', () => {
  const existing = [
    { id: 'a', name: 'Айгүл С.' },
    { id: 'b', name: 'Нұрлан А.' },
    { id: 'c', name: 'Айгүл С.' },
  ]
  assert.deepEqual(keepIds(['Нұрлан А.', 'Айгүл С.', 'Айгүл С.', 'Ерлан'], existing), [
    { id: 'b', name: 'Нұрлан А.' },
    { id: 'a', name: 'Айгүл С.' },
    { id: 'c', name: 'Айгүл С.' },
    { name: 'Ерлан' },
  ])
})
