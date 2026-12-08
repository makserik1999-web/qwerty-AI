import type { Question } from '../api'

const LETTERS = ['A', 'B', 'C', 'D']

/**
 * A question and its four options, sized for the back row. The options can be
 * picked (Миллионер), taken away (50/50) and, once revealed, the right one
 * lights up and the explanation follows.
 */
export function QuestionBoard({
  question,
  number,
  reveal = false,
  hidden = [],
  selected = null,
  onSelect,
}: {
  question: Question
  /** "3 / 12" above the question, when given. */
  number?: string
  reveal?: boolean
  hidden?: number[]
  selected?: number | null
  onSelect?: (index: number) => void
}) {
  return (
    <div className="question-board">
      {number ? <p className="question-board__number">{number}</p> : null}
      <p className="question-board__text">{question.text}</p>
      <ol className="question-board__options">
        {question.options.map((option, index) => {
          const gone = hidden.includes(index)
          const state = reveal
            ? index === question.correct
              ? 'is-right'
              : index === selected
                ? 'is-wrong'
                : 'is-dim'
            : index === selected
              ? 'is-picked'
              : ''
          return (
            <li key={index} className={['question-board__option', state, gone && 'is-gone'].filter(Boolean).join(' ')}>
              <button
                type="button"
                disabled={!onSelect || reveal || gone}
                onClick={() => onSelect?.(index)}
                aria-pressed={onSelect ? index === selected : undefined}
              >
                <span className="question-board__letter">{LETTERS[index]}</span>
                <span className="question-board__label">{gone ? '' : option}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {reveal && question.explanation ? <p className="question-board__why">{question.explanation}</p> : null}
    </div>
  )
}
