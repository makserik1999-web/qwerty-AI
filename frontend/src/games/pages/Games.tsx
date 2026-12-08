import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Alert,
  Button,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Skeleton,
  useToast,
} from '../../components/ui'
import { generationRefusal, ApiError } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate } from '../../lib/utils'
import { Mascot } from '../../mascot/Mascot'
import { failureOf, useMascot } from '../../mascot/context'
import type { Emotion } from '../../mascot/engine'
import { deleteGame, generateGame, listGames, type Allowance, type GameKind, type GameSummary } from '../api'
import { GAME_GRADES, GAME_SUBJECTS, kindInfo, KINDS, subjectLabel } from '../kinds'
import '../../classroom/classroom.css'
import '../../tools/tools.css'
import '../games.css'

/**
 * «Ойындар»: the eight games, the teacher's saved ones, and how many more can
 * be made this week. Making one asks the model; playing a saved one does not,
 * and costs nothing.
 */
export function Games() {
  const { t, lang } = useI18n()
  const { toast } = useToast()
  const [games, setGames] = useState<GameSummary[] | null>(null)
  const [allowance, setAllowance] = useState<Allowance | null>(null)
  const [failed, setFailed] = useState(false)
  const [making, setMaking] = useState<GameKind | null>(null)
  const [removing, setRemoving] = useState<GameSummary | null>(null)

  async function load() {
    try {
      const answer = await listGames()
      setGames(answer.games)
      setAllowance(answer.allowance)
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function remove(game: GameSummary) {
    setRemoving(null)
    try {
      await deleteGame(game.id)
      setGames((list) => (list ?? []).filter((g) => g.id !== game.id))
      toast(t('games.deleted'), 'success')
    } catch {
      toast(t('games.deleteFailed'), 'error')
    }
  }

  // The app's own formatter: browsers' Kazakh month names are not to be relied on.
  const date = (iso: string | null) => (iso ? formatDate(iso, lang) : '')

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1 className="page__title">{t('games.title')}</h1>
          <p className="page__subtitle">{t('games.subtitle')}</p>
        </div>
      </header>

      {allowance ? <AllowanceNote allowance={allowance} date={date} /> : null}

      <ul className="tool-grid">
        {KINDS.map((kind) => (
          <li key={kind.id}>
            <button type="button" className="tool-tile game-tile" onClick={() => setMaking(kind.id)}>
              <span className="tool-tile__icon">
                <Icon name={kind.icon} size={28} />
              </span>
              <span className="tool-tile__title">{t(kind.title)}</span>
              <span className="tool-tile__body">{t(kind.body)}</span>
            </button>
          </li>
        ))}
      </ul>

      <section className="stack saved-games">
        <h2 className="section-title">{t('games.saved')}</h2>
        {failed ? (
          <Alert tone="error">{t('games.loadFailed')}</Alert>
        ) : games === null ? (
          <Skeleton height="72px" />
        ) : games.length === 0 ? (
          <EmptyState icon="gamepad" title={t('games.noneTitle')} body={t('games.noneBody')} />
        ) : (
          <ul className="saved-games__list">
            {games.map((game) => {
              const info = kindInfo(game.kind)
              return (
                <li key={game.id} className="saved-game">
                  <span className="saved-game__icon">
                    <Icon name={info.icon} size={22} />
                  </span>
                  <Link to={`/app/games/${game.id}`} className="saved-game__main">
                    <span className="saved-game__title">{game.title}</span>
                    <span className="saved-game__meta">
                      {t(info.title)} · {t(subjectLabel(game.subject))} · {t('games.gradeN', { n: game.grade })} ·{' '}
                      {t('games.items', { n: game.size })}
                      {game.lastPlayedAt ? ` · ${t('games.playedOn', { date: date(game.lastPlayedAt) })}` : ''}
                    </span>
                  </Link>
                  <Link to={`/app/games/${game.id}`} className="btn btn--primary btn--sm">
                    <Icon name="play" size={16} />
                    <span>{t('games.play')}</span>
                  </Link>
                  <IconButton icon="trash" label={t('games.delete')} onClick={() => setRemoving(game)} />
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {making ? (
        <NewGameModal
          kind={making}
          allowance={allowance}
          onClose={() => setMaking(null)}
          onSpent={() => void load()}
        />
      ) : null}

      <Modal
        open={removing !== null}
        title={t('games.deleteTitle')}
        description={removing ? t('games.deleteBody', { title: removing.title }) : ''}
        onClose={() => setRemoving(null)}
        closeLabel={t('common.close')}
        footer={
          <>
            <Button onClick={() => setRemoving(null)}>{t('common.cancel')}</Button>
            <Button variant="danger" onClick={() => removing && void remove(removing)}>
              {t('games.delete')}
            </Button>
          </>
        }
      />
    </div>
  )
}

function AllowanceNote({ allowance, date }: { allowance: Allowance; date: (iso: string | null) => string }) {
  const { t } = useI18n()
  if (allowance.plan === 'ustaz') {
    return (
      <p className="allowance-note">
        <Icon name="sparkle" size={18} />
        {allowance.left <= 10 ? t('games.allowance.fairUse', { n: allowance.left }) : t('games.allowance.ustaz')}
      </p>
    )
  }
  return (
    <p className={['allowance-note', allowance.left === 0 && 'is-out'].filter(Boolean).join(' ')}>
      <Icon name="info" size={18} />
      {allowance.left > 0
        ? t('games.allowance.left', { n: allowance.left, limit: allowance.limit })
        : t('games.allowance.out', { date: date(allowance.nextAt) })}{' '}
      <Link to="/app/billing">{t('games.allowance.ustazLink')}</Link>
    </p>
  )
}

function NewGameModal({
  kind,
  allowance,
  onClose,
  onSpent,
}: {
  kind: GameKind
  allowance: Allowance | null
  onClose: () => void
  onSpent: () => void
}) {
  const { t, lang: uiLang } = useI18n()
  const navigate = useNavigate()
  const { enabled: mascotOn, done } = useMascot()
  const info = kindInfo(kind)
  const [topic, setTopic] = useState('')
  const [subject, setSubject] = useState<string>('physics')
  const [grade, setGrade] = useState(7)
  const [lang, setLang] = useState<'kk' | 'ru'>(uiLang === 'ru' ? 'ru' : 'kk')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [mood, setMood] = useState<Emotion | null>(null)
  const out = allowance !== null && allowance.left === 0

  function describe(failure: unknown): string {
    const refusal = generationRefusal(failure)
    if (refusal) return refusal.startsWith('plan.refusal.exhausted') ? t('games.err.limit') : t(refusal)
    if (failure instanceof ApiError) {
      if (failure.reason === 'generator_unavailable' || failure.status === 503) return t('games.err.unavailable')
      if (failure.status === 504) return t('games.err.timeout')
      if (failure.reason === 'game_unusable') return t('games.err.unusable')
      if (failure.status === 429) return t('games.err.hourly')
      if (failure.status === 0) return t('games.err.offline')
    }
    return t('games.err.failed')
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    if (!topic.trim()) {
      setError(t('games.topicNeeded'))
      return
    }
    setBusy(true)
    setMood('think')
    try {
      const game = await generateGame({ kind, topic: topic.trim(), subject, grade, lang })
      if (mascotOn) {
        setMood('eureka')
        await new Promise((resolve) => window.setTimeout(resolve, 1600))
      }
      done()
      navigate(`/app/games/${game.id}`)
    } catch (failure) {
      setError(describe(failure))
      const why = failureOf(failure)
      setMood(why === 'broken' ? 'angry' : why ? 'sad' : 'angry')
      onSpent()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open title={t(info.title)} description={t(info.body)} onClose={busy ? () => undefined : onClose} closeLabel={t('common.close')} wide>
      {busy ? (
        <div className="stack stack-md game-writing" role="status" aria-live="polite">
          {mood ? <Mascot emotion={mood} size={130} className="mascot-inline" /> : null}
          <p className="text-secondary">{mood === 'eureka' ? t('mascot.ready') : t('games.writing')}</p>
          <p className="caption">{t('games.writingHint')}</p>
        </div>
      ) : (
        <form className="stack stack-md" onSubmit={submit}>
          {mood && error ? <Mascot emotion={mood} size={100} className="mascot-inline" /> : null}
          <Field label={t('common.topic')} hint={t('games.topicHint')}>
            {(field) => (
              <Input
                {...field}
                value={topic}
                maxLength={200}
                autoFocus
                placeholder={t('games.topicPlaceholder')}
                onChange={(e) => setTopic(e.target.value)}
              />
            )}
          </Field>
          <div className="row row-wrap">
            <Field label={t('common.subject')} className="grow">
              {(field) => (
                <Select
                  {...field}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  options={GAME_SUBJECTS.map((s) => ({ value: s, label: t(subjectLabel(s)) }))}
                />
              )}
            </Field>
            <Field label={t('common.grade')}>
              {(field) => (
                <Select
                  {...field}
                  value={String(grade)}
                  onChange={(e) => setGrade(Number(e.target.value))}
                  options={GAME_GRADES.map((g) => ({ value: String(g), label: String(g) }))}
                />
              )}
            </Field>
            <div className="field">
              <span className="field__label">{t('common.language')}</span>
              <SegmentedControl
                label={t('common.language')}
                value={lang}
                onChange={setLang}
                options={[
                  { value: 'kk', label: 'Қазақша' },
                  { value: 'ru', label: 'Русский' },
                ]}
              />
            </div>
          </div>
          {error ? <Alert tone="error">{error}</Alert> : null}
          {out ? <Alert tone="warning">{t('games.err.limit')}</Alert> : null}
          <div className="row row-end">
            <Button onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" variant="primary" icon="sparkle" disabled={out}>
              {t('games.make')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}
