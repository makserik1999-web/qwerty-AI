// Run with `npm test` (Node runs the TypeScript directly).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toLatex, upgradePlainMath } from './plainMath.ts'

test('powers, fractions and integrals become LaTeX', () => {
  assert.equal(toLatex('x^(n + 1) / (n + 1)'), '\\frac{x^{n + 1}}{n + 1}')
  assert.equal(toLatex('5 * (x^5 / 5)'), '5 \\cdot \\frac{x^{5}}{5}')
  assert.equal(toLatex('∫ x^4 dx'), '\\int x^{4}\\,dx')
  assert.equal(toLatex('5x^4 - x + 2 - 3x^(-2)'), '5 x^{4} - x + 2 - 3 x^{-2}')
  assert.equal(toLatex('x^5 - (1/2)x^2 + 2x + 3/x + C'), 'x^{5} - \\frac{1}{2} x^{2} + 2 x + \\frac{3}{x} + C')
  assert.equal(toLatex('-3 * (x^(-1) / (-1))'), '-3 \\cdot \\frac{x^{-1}}{-1}')
  assert.equal(toLatex('√(x + 1)'), '\\sqrt{x + 1}')
  assert.equal(toLatex('sqrt(x)^2'), '\\sqrt{x}^{2}')
  assert.equal(toLatex('(5x^2 - 2) / (3^5 - √3)'), '\\frac{5 x^{2} - 2}{3^{5} - \\sqrt{3}}')
  assert.equal(toLatex('E = mc^2'), 'E = m c^{2}')
  assert.equal(toLatex('x² + y^2'), 'x^{2} + y^{2}')
})

test('a bracketed sum keeps its brackets', () => {
  assert.equal(toLatex('(x + 1)^2'), '\\left(x + 1\\right)^{2}')
  assert.equal(toLatex('2(x^2 + 1)'), '2 \\left(x^{2} + 1\\right)')
})

test('what is not clearly maths is refused', () => {
  assert.equal(toLatex('a/b'), null) // no power, root or integral
  assert.equal(toLatex('the x^2'), null)
  assert.equal(toLatex('x^'), null)
  assert.equal(toLatex('(x^2'), null)
  assert.equal(toLatex('2 3^2'), null)
})

test('a line that is only a formula is set as display maths', () => {
  assert.equal(upgradePlainMath('x^5 - (x^2 / 2) + 2x + (3 / x) + C'),
    '$$x^{5} - \\frac{x^{2}}{2} + 2 x + \\frac{3}{x} + C$$')
})

test('a formula inside a sentence is set inline and the words stay', () => {
  assert.equal(
    upgradePlainMath('Первое слагаемое: 5 ∫ x^4 dx = 5 * (x^5 / 5) = x^5'),
    'Первое слагаемое: $5 \\int x^{4}\\,dx = 5 \\cdot \\frac{x^{5}}{5} = x^{5}$',
  )
  assert.equal(
    upgradePlainMath('функции ∫ x^n dx = x^(n + 1) / (n + 1) для каждого слагаемого:'),
    'функции $\\int x^{n}\\,dx = \\frac{x^{n + 1}}{n + 1}$ для каждого слагаемого:',
  )
  assert.equal(upgradePlainMath('Then x^2 + 1 = 5 holds.'), 'Then $x^{2} + 1 = 5$ holds.')
})

test('list markers and bold stay Markdown', () => {
  assert.equal(upgradePlainMath('- x^2 + 1'), '- $x^{2} + 1$')
  assert.equal(upgradePlainMath('1. x^2'), '1. $x^{2}$')
  assert.equal(upgradePlainMath('**Ответ:** x^5 + C'), '**Ответ:** $x^{5} + C$')
})

test('existing LaTeX, code and ordinary text are left alone', () => {
  const latex = 'Тогда $x^{2}$ и $$\\int x^2\\,dx$$'
  assert.equal(upgradePlainMath(latex), latex)
  const code = 'Код: `x^2 + 1` и\n```\ny = x^2\n```'
  assert.equal(upgradePlainMath(code), code)
  const prose = 'Скорость 60 км/ч, ответ 3/4, дата 12.05.2026.'
  assert.equal(upgradePlainMath(prose), prose)
  assert.equal(upgradePlainMath('10⁵ Па'), '10⁵ Па')
})
