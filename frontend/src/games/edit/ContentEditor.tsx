import { Button, IconButton, Input, Textarea } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type {
  AnyContent,
  GameKind,
  JeopardyContent,
  PictionaryContent,
  Question,
  QuestionsContent,
  TabooContent,
  WordleContent,
} from '../api'

const LETTERS = ['A', 'B', 'C', 'D']

/**
 * What the model wrote, for the teacher to fix before the class sees it.
 * One editor per shape of content. The server checks the result the same way
 * it checked the model's reply, so what cannot be played cannot be saved.
 */
export function ContentEditor({
  kind,
  value,
  onChange,
}: {
  kind: GameKind
  value: AnyContent
  onChange: (content: AnyContent) => void
}) {
  switch (kind) {
    case 'jeopardy':
      return <BoardEditor value={value as JeopardyContent} onChange={onChange} />
    case 'wordle':
      return <WordsEditor value={value as WordleContent} onChange={onChange} />
    case 'taboo':
      return <CardsEditor value={value as TabooContent} onChange={onChange} />
    case 'pictionary':
      return <TermsEditor value={value as PictionaryContent} onChange={onChange} />
    default:
      return (
        <QuestionsEditor
          value={value as QuestionsContent}
          onChange={onChange}
          fixed={kind === 'millionaire'}
        />
      )
  }
}

function QuestionsEditor({
  value,
  onChange,
  fixed,
}: {
  value: QuestionsContent
  onChange: (content: QuestionsContent) => void
  /** Миллионер's ten steps: edited, not added or taken away. */
  fixed: boolean
}) {
  const { t } = useI18n()
  const set = (i: number, q: Question) => onChange({ questions: value.questions.map((x, j) => (j === i ? q : x)) })

  return (
    <ol className="content-editor">
      {value.questions.map((q, i) => (
        <li key={i} className="content-editor__item">
          <div className="content-editor__head">
            <strong>{i + 1}</strong>
            {!fixed && value.questions.length > 5 ? (
              <IconButton
                icon="trash"
                label={t('games.edit.remove')}
                variant="ghost"
                onClick={() => onChange({ questions: value.questions.filter((_, j) => j !== i) })}
              />
            ) : null}
          </div>
          <Textarea
            aria-label={t('games.edit.question')}
            value={q.text}
            maxLength={400}
            rows={2}
            onChange={(e) => set(i, { ...q, text: e.target.value })}
          />
          <div className="content-editor__options">
            {q.options.map((option, k) => (
              <label key={k} className={['content-editor__option', k === q.correct && 'is-right'].filter(Boolean).join(' ')}>
                <input
                  type="radio"
                  name={`correct-${i}`}
                  checked={k === q.correct}
                  aria-label={t('games.edit.markRight', { letter: LETTERS[k] })}
                  onChange={() => set(i, { ...q, correct: k })}
                />
                <span>{LETTERS[k]}</span>
                <Input
                  aria-label={t('games.edit.option', { letter: LETTERS[k] })}
                  value={option}
                  maxLength={120}
                  onChange={(e) => set(i, { ...q, options: q.options.map((o, m) => (m === k ? e.target.value : o)) })}
                />
              </label>
            ))}
          </div>
        </li>
      ))}
      {!fixed && value.questions.length < 30 ? (
        <li>
          <Button
            icon="plus"
            onClick={() =>
              onChange({
                questions: [...value.questions, { text: '', options: ['', '', '', ''], correct: 0, explanation: '' }],
              })
            }
          >
            {t('games.edit.addQuestion')}
          </Button>
        </li>
      ) : null}
    </ol>
  )
}

function BoardEditor({ value, onChange }: { value: JeopardyContent; onChange: (c: JeopardyContent) => void }) {
  const { t } = useI18n()
  const setCategory = (c: number, next: JeopardyContent['categories'][number]) =>
    onChange({ categories: value.categories.map((x, j) => (j === c ? next : x)) })

  return (
    <div className="content-editor">
      {value.categories.map((category, c) => (
        <section key={c} className="content-editor__item">
          <Input
            aria-label={t('games.edit.topic')}
            className="content-editor__title"
            value={category.name}
            maxLength={40}
            onChange={(e) => setCategory(c, { ...category, name: e.target.value })}
          />
          {category.clues.map((clue, r) => (
            <div key={r} className="content-editor__clue">
              <span className="content-editor__value">{(r + 1) * 100}</span>
              <Textarea
                aria-label={t('games.edit.question')}
                rows={2}
                value={clue.q}
                maxLength={300}
                onChange={(e) =>
                  setCategory(c, { ...category, clues: category.clues.map((x, j) => (j === r ? { ...x, q: e.target.value } : x)) })
                }
              />
              <Input
                aria-label={t('games.edit.answer')}
                value={clue.a}
                maxLength={120}
                onChange={(e) =>
                  setCategory(c, { ...category, clues: category.clues.map((x, j) => (j === r ? { ...x, a: e.target.value } : x)) })
                }
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

function WordsEditor({ value, onChange }: { value: WordleContent; onChange: (c: WordleContent) => void }) {
  const { t } = useI18n()
  const set = (i: number, word: WordleContent['words'][number]) =>
    onChange({ words: value.words.map((x, j) => (j === i ? word : x)) })

  return (
    <ol className="content-editor">
      {value.words.map((w, i) => (
        <li key={i} className="content-editor__item content-editor__row">
          <Input
            aria-label={t('games.edit.word')}
            className="content-editor__word"
            value={w.word}
            maxLength={7}
            onChange={(e) => set(i, { ...w, word: e.target.value.toLocaleUpperCase('kk').replace(/\s/g, '') })}
          />
          <Input
            aria-label={t('games.edit.clue')}
            value={w.hint}
            maxLength={200}
            onChange={(e) => set(i, { ...w, hint: e.target.value })}
          />
          {value.words.length > 1 ? (
            <IconButton
              icon="trash"
              label={t('games.edit.remove')}
              variant="ghost"
              onClick={() => onChange({ words: value.words.filter((_, j) => j !== i) })}
            />
          ) : null}
        </li>
      ))}
      {value.words.length < 12 ? (
        <li>
          <Button icon="plus" onClick={() => onChange({ words: [...value.words, { word: '', hint: '' }] })}>
            {t('games.edit.addWord')}
          </Button>
        </li>
      ) : null}
      <li className="caption">{t('games.edit.wordRule')}</li>
    </ol>
  )
}

function CardsEditor({ value, onChange }: { value: TabooContent; onChange: (c: TabooContent) => void }) {
  const { t } = useI18n()
  const set = (i: number, card: TabooContent['cards'][number]) =>
    onChange({ cards: value.cards.map((x, j) => (j === i ? card : x)) })

  return (
    <ol className="content-editor">
      {value.cards.map((card, i) => (
        <li key={i} className="content-editor__item content-editor__row">
          <Input
            aria-label={t('games.edit.term')}
            className="content-editor__term"
            value={card.term}
            maxLength={60}
            onChange={(e) => set(i, { ...card, term: e.target.value })}
          />
          <Input
            aria-label={t('games.edit.banned')}
            value={card.banned.join(', ')}
            onChange={(e) => set(i, { ...card, banned: e.target.value.split(',').map((s) => s.trimStart()).slice(0, 5) })}
          />
          {value.cards.length > 5 ? (
            <IconButton
              icon="trash"
              label={t('games.edit.remove')}
              variant="ghost"
              onClick={() => onChange({ cards: value.cards.filter((_, j) => j !== i) })}
            />
          ) : null}
        </li>
      ))}
      {value.cards.length < 30 ? (
        <li>
          <Button icon="plus" onClick={() => onChange({ cards: [...value.cards, { term: '', banned: ['', '', ''] }] })}>
            {t('games.edit.addCard')}
          </Button>
        </li>
      ) : null}
      <li className="caption">{t('games.edit.bannedRule')}</li>
    </ol>
  )
}

function TermsEditor({ value, onChange }: { value: PictionaryContent; onChange: (c: PictionaryContent) => void }) {
  const { t } = useI18n()
  return (
    <div className="content-editor">
      <Textarea
        aria-label={t('games.edit.terms')}
        rows={12}
        value={value.words.join('\n')}
        onChange={(e) => onChange({ words: e.target.value.split('\n') })}
      />
      <p className="caption">{t('games.edit.termsRule')}</p>
    </div>
  )
}

/** What the server will be sent: trailing blanks off, empty lines gone. */
export function tidy(kind: GameKind, content: AnyContent): AnyContent {
  if (kind === 'pictionary') {
    return { words: (content as PictionaryContent).words.map((w) => w.trim()).filter(Boolean) }
  }
  if (kind === 'taboo') {
    return {
      cards: (content as TabooContent).cards.map((c) => ({
        term: c.term.trim(),
        banned: c.banned.map((b) => b.trim()).filter(Boolean),
      })),
    }
  }
  return content
}
