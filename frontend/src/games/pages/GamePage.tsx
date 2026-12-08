import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Alert, Button, EmptyState, Input, LinkButton, SegmentedControl, Skeleton, useToast } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { ToolFrame } from '../../tools/kit/ToolFrame'
import { usePersistent, useWakeLock } from '../../tools/kit/screen'
import { getGame, markPlayed, updateGame, type AnyContent, type Game, type GameKind } from '../api'
import { ContentEditor, tidy } from '../edit/ContentEditor'
import { kindInfo, subjectLabel } from '../kinds'
import type { GameTeam } from '../kit/stage'
import { TeamsSetup } from '../kit/TeamsSetup'
import { Castle } from '../play/Castle'
import { Jeopardy } from '../play/Jeopardy'
import { Millionaire } from '../play/Millionaire'
import { Pictionary } from '../play/Pictionary'
import { Race } from '../play/Race'
import { Taboo } from '../play/Taboo'
import { Tug } from '../play/Tug'
import type { GameSettings, PlayProps } from '../play/types'
import { Wordle } from '../play/Wordle'
import '../../classroom/classroom.css'
import '../../tools/tools.css'
import '../games.css'

/** The seconds a question or turn may have, per game; the first is the default. */
const SECONDS: Partial<Record<GameKind, number[]>> = {
  race: [30, 20, 45, 60],
  jeopardy: [30, 20, 45, 60],
  taboo: [60, 45, 90, 120],
  pictionary: [90, 60, 120],
  tug: [20, 15, 30, 45],
}
const MINUTES: Partial<Record<GameKind, number[]>> = { castle: [10, 5, 15, 0] }

// eslint-friendly map: each game takes the props for its own content.
const PLAYERS: { [K in GameKind]: (props: PlayProps<K>) => JSX.Element } = {
  race: Race,
  millionaire: Millionaire,
  jeopardy: Jeopardy,
  wordle: Wordle,
  taboo: Taboo,
  pictionary: Pictionary,
  tug: Tug,
  castle: Castle,
}

/**
 * One saved game: set it up - teams from the class, the clock, a look at the
 * content and any fixes - then play it on the board. Playing it again is
 * free; only making it counted.
 */
export function GamePage() {
  const { t } = useI18n()
  const { id = '' } = useParams()
  const [game, setGame] = useState<Game | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let alive = true
    getGame(id)
      .then((found) => alive && setGame(found))
      .catch(() => alive && setMissing(true))
    return () => {
      alive = false
    }
  }, [id])

  if (missing) {
    return (
      <div className="page">
        <EmptyState
          icon="gamepad"
          title={t('games.notFound')}
          action={<LinkButton to="/app/games">{t('nav.games')}</LinkButton>}
        />
      </div>
    )
  }
  if (!game) {
    return (
      <div className="page">
        <Skeleton height="320px" />
      </div>
    )
  }
  // Keyed by the game, so its settings and edits start from that game.
  return <GameRoom key={game.id} initial={game} />
}

function GameRoom({ initial }: { initial: Game }) {
  const { t } = useI18n()
  const { toast } = useToast()
  const [game, setGame] = useState<Game>(initial)
  const [playing, setPlaying] = useState(false)
  const [teams, setTeams] = useState<GameTeam[]>([])
  const [draft, setDraft] = useState<AnyContent>(initial.content)
  const [title, setTitle] = useState(initial.title)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const kind = initial.kind
  const [seconds, setSeconds] = usePersistent<number>(`akron.game.seconds.${kind}`, SECONDS[kind]?.[0] ?? 30)
  const [minutes, setMinutes] = usePersistent<number>(`akron.game.minutes.${kind}`, MINUTES[kind]?.[0] ?? 0)

  useWakeLock(playing)

  const info = kindInfo(game.kind)
  const teamed = info.teams[1] > 1
  const dirty = title.trim() !== game.title || JSON.stringify(draft) !== JSON.stringify(game.content)
  const settings: GameSettings = { seconds, minutes }
  const Player = PLAYERS[game.kind] as (props: PlayProps<GameKind>) => JSX.Element

  async function save(): Promise<boolean> {
    setSaving(true)
    setSaveError('')
    try {
      const saved = await updateGame(game.id, { title: title.trim(), content: tidy(game.kind, draft) })
      setGame(saved)
      setDraft(saved.content)
      setTitle(saved.title)
      toast(t('games.savedOk'), 'success')
      return true
    } catch (error) {
      setSaveError(error instanceof ApiError && error.status === 400 ? t('games.saveInvalid') : t('games.saveFailed'))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function start() {
    if (dirty && !(await save())) return
    void markPlayed(game.id).catch(() => undefined)
    setPlaying(true)
  }

  if (playing) {
    return (
      <div className="page page--tool">
        <ToolFrame title={game.title} back="/app/games" backLabel={t('nav.games')}>
          <Player
            content={game.content}
            teams={teamed ? teams : []}
            settings={settings}
            lang={game.lang}
            onExit={() => setPlaying(false)}
          />
        </ToolFrame>
      </div>
    )
  }

  return (
    <div className="page page--tool">
      <ToolFrame title={t(info.title)} back="/app/games" backLabel={t('nav.games')} usesClass={teamed}>
        <div className="game-setup stack stack-lg">
          <div className="game-setup__about">
            <Input aria-label={t('games.titleLabel')} className="game-setup__title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
            <p className="caption">
              {t(subjectLabel(game.subject))} · {t('games.gradeN', { n: game.grade })} · {t('games.items', { n: game.size })}
            </p>
            <p className="text-secondary">{t(info.body)}</p>
          </div>

          {teamed ? <TeamsSetup range={info.teams} teams={teams} onChange={setTeams} /> : null}

          {SECONDS[game.kind] ? (
            <div className="field">
              <span className="field__label">{t('games.secondsLabel')}</span>
              <SegmentedControl
                label={t('games.secondsLabel')}
                value={String(seconds)}
                onChange={(v) => setSeconds(Number(v))}
                options={SECONDS[game.kind]!
                  .slice()
                  .sort((a, b) => a - b)
                  .map((s) => ({ value: String(s), label: t('games.secondsN', { n: s }) }))}
              />
            </div>
          ) : null}
          {MINUTES[game.kind] ? (
            <div className="field">
              <span className="field__label">{t('games.minutesLabel')}</span>
              <SegmentedControl
                label={t('games.minutesLabel')}
                value={String(minutes)}
                onChange={(v) => setMinutes(Number(v))}
                options={MINUTES[game.kind]!.map((m) => ({
                  value: String(m),
                  label: m ? t('games.minutesN', { n: m }) : t('games.noLimit'),
                }))}
              />
            </div>
          ) : null}

          <div className="row row-wrap">
            <Button variant="primary" size="lg" icon="play" loading={saving} onClick={() => void start()}>
              {t('games.start')}
            </Button>
            <Button size="lg" icon="pencil" aria-expanded={editing} onClick={() => setEditing(!editing)}>
              {editing ? t('games.edit.close') : t('games.edit.open')}
            </Button>
            {dirty ? (
              <Button size="lg" loading={saving} onClick={() => void save()}>
                {t('games.edit.save')}
              </Button>
            ) : null}
          </div>
          {saveError ? <Alert tone="error">{saveError}</Alert> : null}

          {editing ? (
            <section className="stack">
              <p className="caption">{t('games.edit.hint')}</p>
              <ContentEditor kind={game.kind} value={draft} onChange={setDraft} />
              <div className="row row-wrap">
                <Button variant="primary" disabled={!dirty} loading={saving} onClick={() => void save()}>
                  {t('games.edit.save')}
                </Button>
                {dirty ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setDraft(game.content)
                      setTitle(game.title)
                      setSaveError('')
                    }}
                  >
                    {t('games.edit.undo')}
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}
        </div>
      </ToolFrame>
    </div>
  )
}
