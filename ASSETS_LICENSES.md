# Graphics, sounds and libraries in the games and tools

| What | Where | Source | Licence |
|---|---|---|---|
| The mascot (atom-cube with chalk) | `frontend/src/mascot/` | Drawn for Akron, from the project's own `akron-mascot.html` | The project's own |
| Game and tool icons | `frontend/src/components/ui/Icon.tsx` | Drawn in this repository as SVG paths | The project's own |
| «Арқан тарту» and «Қамал» scenes: pupils, rope, castles, knights, cracks, sparks | `frontend/src/games/phaser/scenes.ts` | Drawn in code with Phaser's shape primitives, in the brand's colours; no image files | The project's own |
| Confetti, the drawing board, the wheel | `frontend/src/games/kit/`, `frontend/src/tools/kit/` | Drawn on canvas/SVG in code | The project's own |
| Every sound (tick, chime, alarm, success, fail, roll, flip, win) | `frontend/src/tools/kit/sound.ts` | Synthesised at play time with the Web Audio API; no audio files | The project's own |
| Phaser 4 (game engine for the two animated games) | npm `phaser` | https://phaser.io, https://github.com/phaserjs/phaser | MIT |
| eventemitter3 (Phaser's dependency) | npm `eventemitter3` | https://github.com/primus/eventemitter3 | MIT |

No third-party image, sprite, font or sound files are shipped with the games.
Phaser is loaded as a separate chunk, only when «Арқан тарту» or «Қамал» is
opened.
