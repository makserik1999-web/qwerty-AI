import { useEffect, useState } from 'react'
import { ApiError, askDemo, getDemo } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { EXAMPLE_QUESTIONS } from '../../lib/mockData'
import { MarkdownMessage } from '../MarkdownMessage'
import { Alert, Button, Card, Chip, LinkButton, Spinner, Textarea } from '../ui'

type Phase = 'idle' | 'asking' | 'answered' | 'error'

/**
 * "Ask without signing up": the visitor types a question and gets the written
 * explanation an account would get, minus the video.
 *
 * The server decides how many (a couple a day per address, and a ceiling for
 * all visitors together). The box says how many are left and, once they are
 * used, turns into the way to sign up - which is the point of it.
 */
export function GuestDemo() {
  const { t, lang } = useI18n()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [left, setLeft] = useState(0)
  const [question, setQuestion] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [answer, setAnswer] = useState<{ text: string; fromLibrary: boolean } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    getDemo()
      .then((found) => {
        setEnabled(found.enabled)
        setLeft(found.left)
      })
      .catch(() => setEnabled(false))
  }, [])

  async function ask(text: string) {
    const asked = text.trim()
    if (!asked || phase === 'asking') return
    setPhase('asking')
    setProblem(null)
    try {
      const found = await askDemo(asked)
      setAnswer({ text: found.text, fromLibrary: found.fromLibrary })
      setLeft(found.left)
      setPhase('answered')
    } catch (error) {
      const reason = error instanceof ApiError ? error.reason : ''
      if (reason === 'guest_limit') {
        setLeft(0)
        setProblem(error instanceof ApiError && error.data.scope === 'all'
          ? t('landing.try.busyAll')
          : t('landing.try.limit'))
      } else if (reason === 'demo_unavailable') {
        setEnabled(false)
        setProblem(t('landing.try.unavailable'))
      } else {
        setProblem(t('landing.try.error'))
      }
      setPhase('error')
    }
  }

  const spent = left <= 0
  const examples = EXAMPLE_QUESTIONS[lang] ?? EXAMPLE_QUESTIONS.kk

  return (
    <div className="try">
      <div className="try__copy stack stack-md">
        <h2>{t('landing.try.title')}</h2>
        <p className="text-secondary">{t('landing.try.subtitle')}</p>
        <p className="try__more caption">{t('landing.try.more')}</p>
      </div>

      <Card elevation="raised" className="try__box">
        {enabled === false && phase !== 'error' ? (
          <Alert tone="info" action={<LinkButton to="/signup" variant="primary">{t('landing.try.signup')}</LinkButton>}>
            {t('landing.try.unavailable')}
          </Alert>
        ) : (
          <form
            className="stack stack-md"
            onSubmit={(event) => {
              event.preventDefault()
              void ask(question)
            }}
          >
            <Textarea
              aria-label={t('landing.try.title')}
              placeholder={t('landing.try.placeholder')}
              value={question}
              maxLength={300}
              rows={3}
              disabled={phase === 'asking' || spent}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void ask(question)
                }
              }}
            />
            {phase === 'idle' ? (
              <div className="try__examples">
                {examples.map((example) => (
                  <Chip key={example} selected={question === example} onClick={() => setQuestion(example)}>
                    {example}
                  </Chip>
                ))}
              </div>
            ) : null}
            <div className="try__bar">
              <span className="caption">
                {enabled === null ? '' : spent ? '' : t('landing.try.left', { left })}
              </span>
              {spent ? (
                <LinkButton to="/signup" variant="primary" iconAfter="arrowRight">
                  {t('landing.try.signup')}
                </LinkButton>
              ) : (
                <Button type="submit" variant="primary" icon="sparkle" disabled={!question.trim() || phase === 'asking'}>
                  {t('landing.try.submit')}
                </Button>
              )}
            </div>
          </form>
        )}

        {phase === 'asking' ? (
          <div className="try__thinking" role="status">
            <Spinner />
            <span className="text-secondary text-sm">{t('landing.try.thinking')}</span>
          </div>
        ) : null}

        {problem ? (
          <Alert tone={spent ? 'info' : 'warning'} live>
            {problem}
          </Alert>
        ) : null}

        {answer && phase !== 'asking' ? (
          <div className="try__answer">
            {answer.fromLibrary ? <p className="caption">{t('landing.try.fromLibrary')}</p> : null}
            <MarkdownMessage content={answer.text} />
          </div>
        ) : null}
      </Card>
    </div>
  )
}
