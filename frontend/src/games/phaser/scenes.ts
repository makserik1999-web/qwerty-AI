/**
 * The two animated games' scenes, drawn in code - shapes and text, no image
 * files - in the brand's colours. Phaser itself is loaded only when one of
 * these games opens (PhaserStage), so this module imports nothing from it at
 * run time: each factory gets the loaded library and returns the scene class.
 *
 * React keeps the game's state - whose turn, the score, the questions - and
 * tells the scene what happened; the scene only shows it.
 */

type P = typeof Phaser

export const WIDTH = 960
export const HEIGHT = 440
const GROUND = 360
const INK = 0x14203a
const ROPE = 0xc8953f
const SKIN = 0xf6d2a8
const STONE = 0xd5dde8
const STONE_DARK = 0x94a3b8

function hex(color: string): number {
  return parseInt(color.replace('#', ''), 16)
}

const TEXT = (size: number, color = '#14203A'): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
  fontSize: `${size}px`,
  fontStyle: 'bold',
  color,
  stroke: '#ffffff',
  strokeThickness: Math.max(3, Math.round(size / 6)),
})

function drawGround(scene: Phaser.Scene) {
  const g = scene.add.graphics()
  g.fillStyle(0x8fd27a, 1)
  g.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND)
  g.fillStyle(0x6fb85c, 1)
  g.fillRect(0, GROUND, WIDTH, 8)
  return g
}

/** A cartoon pupil in a team shirt: round head, two eyes, arms out. */
function person(scene: Phaser.Scene, color: number, facing: 1 | -1) {
  const g = scene.add.graphics()
  g.fillStyle(color, 1)
  g.fillRoundedRect(-16, -58, 32, 46, 12)
  g.fillStyle(INK, 1)
  g.fillRect(-13, -14, 10, 16)
  g.fillRect(3, -14, 10, 16)
  g.fillStyle(SKIN, 1)
  g.fillCircle(0, -76, 18)
  g.fillStyle(INK, 1)
  g.fillCircle(6 * facing, -79, 3)
  g.fillCircle(-2 * facing, -79, 3)
  g.lineStyle(6, SKIN, 1)
  g.lineBetween(0, -44, 26 * facing, -40)
  return g
}

/* ------------------------------------------------------------ Арқан тарту */

export interface TugApi {
  setTeams(names: [string, string], colors: [string, string]): void
  /** -steps..steps: where the flag is; negative is team 0's side. */
  setPosition(position: number, puller: 0 | 1 | null): void
  cheer(team: 0 | 1): void
}

export function makeTugScene(P: P, steps: number) {
  const STEP = 300 / steps

  return class TugScene extends P.Scene implements TugApi {
    private rope!: Phaser.GameObjects.Container
    private sides: Phaser.GameObjects.Graphics[][] = [[], []]
    private labels: Phaser.GameObjects.Text[] = []
    private lines!: Phaser.GameObjects.Graphics
    private colors: [number, number] = [0x197be6, 0x8b7cf6]

    constructor() {
      super('tug')
    }

    create() {
      drawGround(this)
      this.lines = this.add.graphics()
      const middle = this.add.graphics()
      middle.lineStyle(4, 0xffffff, 0.9)
      for (let y = 70; y < GROUND; y += 24) middle.lineBetween(WIDTH / 2, y, WIDTH / 2, y + 12)

      this.rope = this.add.container(0, 0)
      const rope = this.add.graphics()
      rope.lineStyle(12, ROPE, 1)
      rope.lineBetween(40, 290, WIDTH - 40, 290)
      rope.lineStyle(3, 0x9a6b22, 0.8)
      for (let x = 46; x < WIDTH - 40; x += 18) rope.lineBetween(x, 284, x + 10, 296)
      const flag = this.add.graphics()
      flag.fillStyle(0xe2564d, 1)
      flag.fillTriangle(WIDTH / 2 - 14, 296, WIDTH / 2 + 14, 296, WIDTH / 2, 336)
      flag.fillStyle(0xffffff, 1)
      flag.fillCircle(WIDTH / 2, 290, 9)
      this.rope.add([rope, flag])

      ;[0, 1].forEach((team) => {
        const facing = team === 0 ? 1 : -1
        for (let i = 0; i < 3; i++) {
          const x = team === 0 ? 150 + i * 70 : WIDTH - 150 - i * 70
          const body = person(this, this.colors[team], facing as 1 | -1)
          body.setPosition(x, GROUND)
          body.setRotation(team === 0 ? -0.22 : 0.22)
          this.rope.add(body)
          this.sides[team].push(body)
        }
        const label = this.add.text(team === 0 ? 200 : WIDTH - 200, 36, '', TEXT(30)).setOrigin(0.5)
        this.labels.push(label)
      })
      this.drawLines()
    }

    private drawLines() {
      const g = this.lines
      g.clear()
      ;[0, 1].forEach((team) => {
        const x = WIDTH / 2 + (team === 0 ? -1 : 1) * steps * STEP
        g.lineStyle(8, this.colors[team], 1)
        g.lineBetween(x, 90, x, GROUND)
      })
    }

    setTeams(names: [string, string], colors: [string, string]) {
      this.colors = [hex(colors[0]), hex(colors[1])]
      names.forEach((name, i) => {
        this.labels[i]?.setText(name).setColor(colors[i])
      })
      this.drawLines()
    }

    setPosition(position: number, puller: 0 | 1 | null) {
      this.tweens.add({ targets: this.rope, x: position * STEP, duration: 520, ease: 'Back.Out' })
      if (puller === null) return
      this.sides[puller].forEach((body, i) => {
        this.tweens.add({
          targets: body,
          rotation: puller === 0 ? -0.5 : 0.5,
          duration: 160,
          delay: i * 40,
          yoyo: true,
          ease: 'Quad.Out',
        })
      })
      this.sides[1 - puller].forEach((body) => {
        this.tweens.add({ targets: body, y: GROUND - 10, duration: 120, yoyo: true, ease: 'Sine.InOut' })
      })
    }

    cheer(team: 0 | 1) {
      this.sides[team].forEach((body, i) => {
        body.setRotation(0)
        this.tweens.add({ targets: body, y: GROUND - 40, duration: 260, delay: i * 90, yoyo: true, repeat: 6, ease: 'Quad.Out' })
      })
      this.sides[1 - team].forEach((body) => {
        this.tweens.add({ targets: body, rotation: team === 0 ? 1.3 : -1.3, duration: 500, ease: 'Bounce.Out' })
      })
    }
  }
}

/* ------------------------------------------------------------------ Қамал */

export interface CastleTeam {
  name: string
  color: string
  knights: string[]
}

export interface CastleApi {
  setTeams(teams: [CastleTeam, CastleTeam]): void
  /** A knight of `team` strikes the other castle; `label` names the bonus, if any. */
  attack(team: 0 | 1, knight: number, damage: number, hpAfter: number, label: string, bonus: string): void
  fall(team: 0 | 1): void
}

const MAX_KNIGHTS = 12
const PER_ROW = 6

export function makeCastleScene(P: P, maxHp: number) {
  const CASTLE_X = [130, WIDTH - 130]

  return class CastleScene extends P.Scene implements CastleApi {
    private castles: Phaser.GameObjects.Container[] = []
    private cracks: Phaser.GameObjects.Graphics[] = []
    private bars: Phaser.GameObjects.Graphics[] = []
    private hpText: Phaser.GameObjects.Text[] = []
    private knights: Phaser.GameObjects.Container[][] = [[], []]
    private hp = [maxHp, maxHp]
    private busy = false

    constructor() {
      super('castle')
    }

    create() {
      drawGround(this)
      ;[0, 1].forEach((team) => {
        const castle = this.add.container(CASTLE_X[team], GROUND)
        this.castles.push(castle)
        const crack = this.add.graphics()
        this.cracks.push(crack)
        const bar = this.add.graphics()
        this.bars.push(bar)
        this.hpText.push(this.add.text(CASTLE_X[team], 58, '', TEXT(20)).setOrigin(0.5))
        castle.add(crack)
      })
    }

    private drawCastle(team: 0 | 1, color: number) {
      const castle = this.castles[team]
      const crack = this.cracks[team]
      castle.list.filter((child) => child !== crack).forEach((child) => child.destroy())
      castle.removeAll(false)
      const g = this.add.graphics()
      g.fillStyle(STONE, 1)
      g.lineStyle(3, STONE_DARK, 1)
      g.fillRect(-80, -150, 160, 150)
      g.strokeRect(-80, -150, 160, 150)
      for (const x of [-100, 60]) {
        g.fillRect(x, -200, 40, 200)
        g.strokeRect(x, -200, 40, 200)
        for (let i = 0; i < 3; i++) g.fillRect(x + i * 15, -214, 10, 14)
      }
      for (let i = 0; i < 6; i++) g.fillRect(-76 + i * 28, -164, 16, 14)
      g.fillStyle(color, 1)
      g.fillRect(-80, -120, 160, 12)
      g.fillStyle(0x3b2f2a, 1)
      g.fillRoundedRect(-26, -70, 52, 70, { tl: 26, tr: 26, bl: 0, br: 0 })
      g.lineStyle(3, INK, 1)
      g.lineBetween(0, -150, 0, -232)
      g.fillStyle(color, 1)
      g.fillTriangle(0, -232, team === 0 ? 40 : -40, -220, 0, -208)
      castle.add([g, crack])
    }

    private drawBar(team: 0 | 1) {
      const bar = this.bars[team]
      const share = Math.max(0, this.hp[team]) / maxHp
      const x = CASTLE_X[team] - 80
      bar.clear()
      bar.fillStyle(0xffffff, 0.9)
      bar.fillRoundedRect(x - 3, 75, 166, 20, 8)
      bar.fillStyle(share > 0.5 ? 0x1fa67a : share > 0.25 ? 0xe0a21b : 0xe2564d, 1)
      if (share > 0) bar.fillRoundedRect(x, 78, 160 * share, 14, 6)
      this.hpText[team].setText(`${Math.max(0, this.hp[team])} / ${maxHp}`)
    }

    private drawCracks(team: 0 | 1) {
      const lost = 1 - Math.max(0, this.hp[team]) / maxHp
      const count = lost >= 0.75 ? 6 : lost >= 0.5 ? 4 : lost >= 0.25 ? 2 : 0
      const g = this.cracks[team]
      g.clear()
      g.lineStyle(3, INK, 0.75)
      // The same cracks every time for the same damage: seeded by team and index.
      for (let i = 0; i < count; i++) {
        let x = ((i * 53 + team * 31) % 130) - 65
        let y = -140 + ((i * 37) % 60)
        g.beginPath()
        g.moveTo(x, y)
        for (let s = 0; s < 4; s++) {
          x += ((i + s) % 2 ? 1 : -1) * (6 + ((i * 7 + s * 5) % 9))
          y += 14 + ((s * 11 + i) % 8)
          g.lineTo(x, y)
        }
        g.strokePath()
      }
    }

    private knight(name: string, color: number, facing: 1 | -1, labelY: number) {
      const box = this.add.container(0, 0)
      const g = this.add.graphics()
      g.fillStyle(color, 1)
      g.fillRoundedRect(-12, -40, 24, 32, 6)
      g.fillStyle(INK, 1)
      g.fillRect(-10, -9, 8, 10)
      g.fillRect(2, -9, 8, 10)
      g.fillStyle(0x9aa5b1, 1)
      g.fillCircle(0, -52, 13)
      g.fillStyle(INK, 1)
      g.fillRect(-1 + 4 * facing, -55, 8 * facing, 3)
      g.fillStyle(color, 1)
      g.fillCircle(-12 * facing, -26, 9)
      const sword = this.add.graphics()
      sword.lineStyle(4, 0xe8eef5, 1)
      sword.lineBetween(0, 0, 0, -30)
      sword.lineStyle(4, 0x8a5a2b, 1)
      sword.lineBetween(-6, 0, 6, 0)
      sword.setPosition(14 * facing, -26)
      sword.setRotation(0.5 * facing)
      box.add([g, sword])
      if (name) box.add(this.add.text(0, labelY, name, TEXT(13)).setOrigin(0.5))
      box.setData('sword', sword)
      return box
    }

    setTeams(teams: [CastleTeam, CastleTeam]) {
      teams.forEach((team, index) => {
        const side = index as 0 | 1
        const color = hex(team.color)
        this.drawCastle(side, color)
        this.drawBar(side)
        this.drawCracks(side)
        this.knights[side].forEach((k) => k.destroy())
        const names = team.knights.length ? team.knights.slice(0, MAX_KNIGHTS) : ['', '', '']
        const facing = side === 0 ? 1 : -1
        // Two rows of six, the front one shifted half a step; neighbouring
        // names sit at two heights so that they do not run into each other.
        this.knights[side] = names.map((name, i) => {
          const row = i < PER_ROW ? 0 : 1
          const column = i % PER_ROW
          const step = column * 42 + row * 21
          const x = side === 0 ? 234 + step : WIDTH - 234 - step
          const labelY = column % 2 ? -90 : -74
          const knight = this.knight(name.split(' ')[0], color, facing as 1 | -1, labelY)
          knight.setPosition(x, GROUND - 10 + row * 38)
          knight.setScale(0.92)
          knight.setData('home', knight.x)
          knight.setDepth(10 + row)
          return knight
        })
      })
    }

    attack(team: 0 | 1, knight: number, damage: number, hpAfter: number, label: string, bonus: string) {
      if (this.busy) return
      const enemy = (1 - team) as 0 | 1
      const list = this.knights[team]
      const who = list[Math.min(knight, list.length - 1)]
      if (!who) return
      this.busy = true
      const home = who.getData('home') as number
      const target = CASTLE_X[enemy] + (enemy === 0 ? 110 : -110)
      const sword = who.getData('sword') as Phaser.GameObjects.Graphics
      who.setDepth(30)
      this.tweens.add({
        targets: who,
        x: target,
        duration: 650,
        ease: 'Quad.In',
        onComplete: () => {
          this.tweens.add({
            targets: sword,
            rotation: (team === 0 ? 1 : -1) * 2.2,
            duration: 140,
            yoyo: true,
            onComplete: () => {
              this.hit(enemy, damage, hpAfter, label, bonus)
              this.tweens.add({
                targets: who,
                x: home,
                duration: 700,
                ease: 'Quad.Out',
                onComplete: () => {
                  who.setDepth(10)
                  this.busy = false
                },
              })
            },
          })
        },
      })
    }

    private hit(team: 0 | 1, damage: number, hpAfter: number, label: string, bonus: string) {
      this.hp[team] = hpAfter
      const castle = this.castles[team]
      const x = CASTLE_X[team]
      this.tweens.add({ targets: castle, x: x + 8, duration: 50, yoyo: true, repeat: 4, onComplete: () => castle.setX(x) })
      this.cameras.main.shake(bonus === 'storm' ? 420 : 180, bonus === 'storm' ? 0.012 : 0.005)
      if (bonus === 'storm') this.cameras.main.flash(250, 255, 255, 255)
      if (bonus === 'fire' || bonus === 'storm') this.burst(x, GROUND - 120, bonus === 'fire' ? 0xff7a1a : 0x8b7cf6)
      const pop = this.add.text(x, GROUND - 230, `−${damage}`, TEXT(42, '#E2564D')).setOrigin(0.5).setDepth(40)
      this.tweens.add({ targets: pop, y: pop.y - 60, alpha: 0, duration: 1300, ease: 'Quad.Out', onComplete: () => pop.destroy() })
      if (label) {
        const tag = this.add.text(WIDTH / 2, 130, label, TEXT(40, '#F2B84B')).setOrigin(0.5).setDepth(40).setScale(0.4)
        this.tweens.add({ targets: tag, scale: 1, duration: 300, ease: 'Back.Out' })
        this.tweens.add({ targets: tag, alpha: 0, delay: 1300, duration: 400, onComplete: () => tag.destroy() })
      }
      this.drawBar(team)
      this.drawCracks(team)
    }

    private burst(x: number, y: number, color: number) {
      for (let i = 0; i < 18; i++) {
        const dot = this.add.graphics().setDepth(35)
        dot.fillStyle(i % 3 ? color : 0xf2b84b, 1)
        dot.fillCircle(0, 0, 5 + (i % 4) * 2)
        dot.setPosition(x + ((i * 23) % 90) - 45, y + ((i * 17) % 50) - 25)
        this.tweens.add({
          targets: dot,
          y: dot.y - 60 - (i % 5) * 12,
          alpha: 0,
          duration: 700 + (i % 6) * 80,
          ease: 'Quad.Out',
          onComplete: () => dot.destroy(),
        })
      }
    }

    fall(team: 0 | 1) {
      const castle = this.castles[team]
      this.tweens.add({ targets: castle, y: GROUND + 60, angle: team === 0 ? -8 : 8, alpha: 0.35, duration: 1200, ease: 'Quad.In' })
      this.burst(CASTLE_X[team], GROUND - 60, 0x94a3b8)
      this.knights[1 - team].forEach((k, i) => {
        this.tweens.add({ targets: k, y: k.y - 30, duration: 240, delay: i * 60, yoyo: true, repeat: 5 })
      })
    }
  }
}
