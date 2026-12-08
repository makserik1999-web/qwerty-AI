import { useEffect, useRef, useState } from 'react'
import { Spinner } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import { HEIGHT, WIDTH } from './scenes'

type SceneClass = new () => Phaser.Scene

/**
 * A Phaser canvas inside React. The library is fetched here, the first time
 * one of the two animated games opens, and nowhere else - the rest of the app
 * never downloads it. The scene is handed back through `onReady` once it has
 * drawn itself; the game is destroyed with the component.
 */
export function PhaserStage<Api>({
  make,
  onReady,
}: {
  /** The scene class, made from the loaded library. */
  make: (P: typeof Phaser) => SceneClass
  onReady: (scene: Api) => void
}) {
  const { t } = useI18n()
  const host = useRef<HTMLDivElement>(null)
  const ready = useRef(onReady)
  ready.current = onReady
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => {
    let game: Phaser.Game | null = null
    let cancelled = false
    import('phaser')
      .then((loaded) => {
        if (cancelled || !host.current) return
        const P = ((loaded as unknown as { default?: typeof Phaser }).default ?? loaded) as typeof Phaser
        const Scene = make(P)
        const scene = new Scene()
        game = new P.Game({
          type: P.AUTO,
          parent: host.current,
          width: WIDTH,
          height: HEIGHT,
          transparent: true,
          banner: false,
          audio: { noAudio: true },
          scale: { mode: P.Scale.FIT, autoCenter: P.Scale.CENTER_BOTH },
          scene: [scene],
        })
        // A scene's own events exist only once the game has booted it, so
        // wait for the game first; by then it has usually drawn itself too.
        const handOver = () => {
          if (cancelled) return
          setState('ready')
          ready.current(scene as unknown as Api)
        }
        game.events.once(P.Core.Events.READY, () => {
          if (scene.sys.settings.status >= P.Scenes.RUNNING) handOver()
          else scene.events.once(P.Scenes.Events.CREATE, handOver)
        })
      })
      .catch(() => {
        if (!cancelled) setState('failed')
      })
    return () => {
      cancelled = true
      game?.destroy(true)
    }
    // One game per mount: the scene class does not change under it.
    // (The factory is a module-level function in both callers.)
  }, [make])

  return (
    <div className="phaser-stage">
      <div ref={host} className="phaser-stage__canvas" />
      {state === 'loading' ? (
        <div className="phaser-stage__note">
          <Spinner />
        </div>
      ) : state === 'failed' ? (
        <div className="phaser-stage__note">{t('games.animationFailed')}</div>
      ) : null}
    </div>
  )
}
