/**
 * Plain-text maths in an answer, typed back into LaTeX so KaTeX can set it.
 *
 * Until the explanation prompt asked for LaTeX, the model wrote formulas the
 * way a chat message would: `x^(n + 1) / (n + 1)`, `5 * (x^5 / 5)`, `∫ x^4 dx`.
 * Every answer stored before that - history, the library, the answer cache -
 * still reads like that, and a reader sees the carets and slashes as typed.
 *
 * This only rewrites what it can parse completely as an expression and what
 * is unmistakably maths (it has a power, an integral or a root). Anything it
 * is unsure of stays exactly as written: a wrong formula is worse than an
 * ugly one. Code and existing $...$ maths are never touched.
 */

/** Text that already has a meaning of its own and is left alone. */
const PROTECTED =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\])/

/** A Markdown marker in front of a line, kept outside the maths. */
const LINE_MARKER = /^(\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)?)/

/** Only these make a stretch of text worth rewriting. */
const TRIGGER = /[\^∫√]|sqrt\(/

const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-',
}

const FUNCTIONS: Record<string, string> = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', tg: '\\operatorname{tg}',
  cot: '\\cot', ctg: '\\operatorname{ctg}', ln: '\\ln', log: '\\log',
  exp: '\\exp', arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan',
  arctg: '\\operatorname{arctg}', lim: '\\lim', max: '\\max', min: '\\min',
}

const RELATIONS: Record<string, string> = {
  '=': '=', '≈': '\\approx', '≠': '\\neq', '≤': '\\le', '≥': '\\ge',
}

const isDigit = (ch: string | undefined) => !!ch && ch >= '0' && ch <= '9'
const isLetter = (ch: string | undefined) => !!ch && /[A-Za-z]/.test(ch)

/** Whether `line[i]` can belong to a formula. */
function allowedAt(line: string, i: number): boolean {
  const ch = line[i]
  if (/[A-Za-z0-9^()+\-−*·×÷/=≈≠≤≥∫√π'\s]/.test(ch) || ch in SUPERSCRIPTS) {
    // `**` is Markdown bold around the formula, not a product.
    if (ch === '*' && (line[i - 1] === '*' || line[i + 1] === '*')) return false
    return true
  }
  // A decimal point, but not the full stop that ends the sentence.
  return ch === '.' && isDigit(line[i - 1]) && isDigit(line[i + 1])
}

type Token =
  | { t: 'num'; v: string }
  | { t: 'id'; v: string }
  | { t: 'fn'; v: string }
  | { t: 'd'; v: string }
  | { t: 'op'; v: string }
  | { t: 'rel'; v: string }

/** Throws on anything that does not read as maths, such as an ordinary word. */
function tokenize(text: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (/\s/.test(ch)) { i++; continue }
    if (isDigit(ch)) {
      let j = i
      while (isDigit(text[j]) || (text[j] === '.' && isDigit(text[j + 1]))) j++
      out.push({ t: 'num', v: text.slice(i, j) })
      i = j
      continue
    }
    if (isLetter(ch)) {
      let j = i
      while (isLetter(text[j])) j++
      const word = text.slice(i, j)
      const lower = word.toLowerCase()
      if (lower === 'sqrt') out.push({ t: 'fn', v: 'sqrt' })
      else if (lower === 'pi') out.push({ t: 'id', v: '\\pi' })
      else if (lower in FUNCTIONS) out.push({ t: 'fn', v: FUNCTIONS[lower] })
      else if (word.length === 1) out.push({ t: 'id', v: word })
      else if (/^d[xyztuvsrw]$/.test(word)) out.push({ t: 'd', v: word })
      else {
        // `mc^2`, `2ab`: letters glued to a number, power or bracket are a
        // product of variables. A free-standing word is prose.
        const glued = /[0-9)]/.test(text[i - 1] ?? '') || /[0-9^²³⁴]/.test(text[j] ?? '')
        if (!glued || word.length > 3) throw new Error('word')
        for (const letter of word) out.push({ t: 'id', v: letter })
      }
      i = j
      continue
    }
    if (ch in SUPERSCRIPTS) {
      let j = i
      let exp = ''
      while (text[j] in SUPERSCRIPTS) exp += SUPERSCRIPTS[text[j++]]
      out.push({ t: 'op', v: '^' })
      if (exp.startsWith('-')) {
        out.push({ t: 'op', v: '-' })
        exp = exp.slice(1)
      }
      if (!exp) throw new Error('superscript')
      out.push({ t: 'num', v: exp })
      i = j
      continue
    }
    if (ch in RELATIONS) { out.push({ t: 'rel', v: RELATIONS[ch] }); i++; continue }
    const op = ({ '−': '-', '·': '*', '×': '*', '÷': '/' } as Record<string, string>)[ch] ?? ch
    if ('+-*/^()∫√π\''.includes(op)) {
      if (op === 'π') out.push({ t: 'id', v: '\\pi' })
      else out.push({ t: 'op', v: op })
      i++
      continue
    }
    throw new Error(`char ${ch}`)
  }
  return out
}

type Kind = 'atom' | 'frac' | 'group' | 'other'
interface Node {
  tex: string
  kind: Kind
  /** A bracketed group without its brackets, for where they would be noise. */
  bare?: string
  /** What the brackets hold. */
  inner?: Kind
}

const bareOf = (node: Node) => node.bare ?? node.tex

class Parser {
  private pos = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  parse(): string {
    const tex = this.relation()
    if (this.pos !== this.tokens.length) throw new Error('trailing')
    return tex
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }

  private isOp(v: string): boolean {
    const tok = this.peek()
    return !!tok && tok.t === 'op' && tok.v === v
  }

  private relation(): string {
    let tex = this.sum().tex
    while (this.peek()?.t === 'rel') {
      const rel = this.tokens[this.pos++].v
      tex += ` ${rel} ${this.sum().tex}`
    }
    return tex
  }

  private sum(): Node {
    let tex = ''
    let terms = 0
    if (this.isOp('-') || this.isOp('+')) {
      tex = this.tokens[this.pos++].v
    }
    let last = this.product()
    tex += this.inline(last)
    terms++
    while (this.isOp('+') || this.isOp('-')) {
      const sign = this.tokens[this.pos++].v
      last = this.product()
      tex += ` ${sign} ${this.inline(last)}`
      terms++
    }
    if (terms === 1 && !tex.startsWith('-') && !tex.startsWith('+')) return last
    return { tex, kind: 'other' }
  }

  private startsFactor(): boolean {
    const tok = this.peek()
    if (!tok) return false
    if (tok.t === 'num' || tok.t === 'id' || tok.t === 'fn' || tok.t === 'd') return true
    return tok.t === 'op' && (tok.v === '(' || tok.v === '∫' || tok.v === '√')
  }

  private product(): Node {
    let left = this.factor()
    let count = 1
    let tex = this.inline(left)
    let lastWasNumber = left.kind === 'atom' && /^[0-9.]+$/.test(left.tex)
    for (;;) {
      if (this.isOp('*')) {
        this.pos++
        const right = this.factor()
        tex = `${tex} \\cdot ${this.inline(right)}`
        lastWasNumber = false
        count++
      } else if (this.isOp('/')) {
        this.pos++
        const right = this.factor()
        const top = count === 1 ? bareOf(left) : tex
        tex = `\\frac{${top}}{${bareOf(right)}}`
        left = { tex, kind: 'frac' }
        count = 1
        lastWasNumber = false
        continue
      } else if (this.startsFactor()) {
        const tok = this.peek()!
        // `2 3` is two numbers in a sentence, not a product.
        if (lastWasNumber && tok.t === 'num') throw new Error('numbers')
        const right = this.factor()
        tex = right.kind === 'atom' && right.tex.startsWith('\\,')
          ? `${tex}${right.tex}`
          : `${tex} ${this.inline(right)}`
        lastWasNumber = right.kind === 'atom' && /^[0-9.]+$/.test(right.tex)
        count++
      } else {
        break
      }
      left = { tex, kind: 'other' }
    }
    return count === 1 ? left : { tex, kind: 'other' }
  }

  /** A factor inside a product: a bracketed lone fraction loses its brackets. */
  private inline(node: Node): string {
    return node.kind === 'group' && node.inner === 'frac' ? bareOf(node) : node.tex
  }

  private factor(): Node {
    const base = this.primary()
    if (this.isOp('\'')) {
      this.pos++
      base.tex += '\''
      base.kind = 'other'
    }
    if (!this.isOp('^')) return base
    this.pos++
    const exponent = this.exponent()
    const baseTex = base.kind === 'frac' ? `\\left(${base.tex}\\right)` : base.tex
    return { tex: `${baseTex}^{${exponent}}`, kind: 'other' }
  }

  private exponent(): string {
    if (this.isOp('-') || this.isOp('+')) {
      const sign = this.tokens[this.pos++].v
      return sign + bareOf(this.primary())
    }
    return bareOf(this.primary())
  }

  private primary(): Node {
    const tok = this.peek()
    if (!tok) throw new Error('end')
    this.pos++
    if (tok.t === 'num' || tok.t === 'id') return { tex: tok.v, kind: 'atom' }
    if (tok.t === 'd') return { tex: `\\,${tok.v}`, kind: 'atom' }
    if (tok.t === 'fn') {
      // The power after `sqrt(x)^2` belongs to the root, not to x.
      const arg = this.primary()
      if (tok.v === 'sqrt') return { tex: `\\sqrt{${bareOf(arg)}}`, kind: 'other' }
      return { tex: `${tok.v} ${arg.tex}`, kind: 'other' }
    }
    if (tok.t === 'op' && tok.v === '√') {
      return { tex: `\\sqrt{${bareOf(this.primary())}}`, kind: 'other' }
    }
    if (tok.t === 'op' && tok.v === '∫') return { tex: '\\int', kind: 'other' }
    if (tok.t === 'op' && tok.v === '(') {
      const inner = this.sum()
      if (this.peek()?.t === 'rel') throw new Error('relation in brackets')
      if (!this.isOp(')')) throw new Error('unclosed')
      this.pos++
      return {
        tex: `\\left(${inner.tex}\\right)`,
        kind: 'group',
        bare: inner.tex,
        inner: inner.kind === 'group' ? 'other' : inner.kind,
      }
    }
    throw new Error('unexpected')
  }
}

/** The stretch as LaTeX, or null when it is not a whole expression. */
export function toLatex(text: string): string | null {
  if (!TRIGGER.test(text)) return null
  try {
    const tokens = tokenize(text)
    if (!tokens.length) return null
    return new Parser(tokens).parse()
  } catch {
    return null
  }
}

/** One stretch of formula-looking text, with the maths in it marked up. */
function upgradeSpan(span: string): string {
  if (!TRIGGER.test(span)) return span
  const words = [...span.matchAll(/\S+/g)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }))
  if (words.length > 60) return span
  let out = ''
  let cursor = 0
  let i = 0
  while (i < words.length) {
    let found = false
    // The longest window from here that is a whole expression.
    for (let j = words.length; j > i; j--) {
      const text = span.slice(words[i].start, words[j - 1].end)
      if (!TRIGGER.test(text)) continue
      const tex = toLatex(text)
      if (tex === null) continue
      out += span.slice(cursor, words[i].start) + `$${tex}$`
      cursor = words[j - 1].end
      i = j
      found = true
      break
    }
    if (!found) i++
  }
  return out + span.slice(cursor)
}

function upgradeLine(line: string): string {
  if (!TRIGGER.test(line)) return line
  const marker = (LINE_MARKER.exec(line)?.[1]) ?? ''
  const body = line.slice(marker.length)

  // A line that is nothing but a formula is set on its own, centred.
  const whole = body.trim()
  const alone = !marker.trim() ? toLatex(whole) : null
  if (alone !== null && whole.length > 0) {
    return `${marker}${body.slice(0, body.indexOf(whole))}$$${alone}$$`
  }

  let out = ''
  let i = 0
  while (i < body.length) {
    if (!allowedAt(body, i)) {
      out += body[i++]
      continue
    }
    let j = i
    while (j < body.length && allowedAt(body, j)) j++
    out += upgradeSpan(body.slice(i, j))
    i = j
  }
  return marker + out
}

/** The answer with its plain-text formulas written as $...$ / $$...$$. */
export function upgradePlainMath(text: string): string {
  if (!text || !TRIGGER.test(text)) return text
  return text
    .split(PROTECTED)
    .map((piece, index) => (index % 2 === 1 ? piece : piece.split('\n').map(upgradeLine).join('\n')))
    .join('')
}
