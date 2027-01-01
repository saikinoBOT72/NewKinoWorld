// 島の音。波、風、葉ずれ、雨、夜の虫、鳥、池。いる場所と天気と時刻から、どれをどれだけ鳴らすかを決める。
import type { Point } from '#shared/boxes.ts'
import type { Grove } from '#shared/gather.ts'
import { GALE } from '#shared/wind.ts'
import { PONDS, ashore } from '#shared/water.ts'
import { COMPASS, seaward, shelter, woods } from './ears.ts'
import type { Mixer } from './mixer.ts'

export interface Air { rain: number; dust: number; force: number; night: boolean; way: number }      // force = 風の段 (wind.ts)、night と way = 時刻 (day.ts)
const PROBE = .2, WOODS = 1      // 屋内かと、木の多さを調べ直す間 (秒)
const METAL = 3      // 屋根がこの段階 (pieces.json) から上なら、鉄板の音
const SINGERS = ['song', 'call', 'call', 'chatter']
const DAWN = 8      // 朝と夕方の、虫と鳥の入れかわる速さ

const ramp = (v: number, low: number, high: number) => { const t = Math.max(0, Math.min(1, (v - low) / (high - low))); return t * t * (3 - 2 * t) }
const some = (low: number, high: number) => low + Math.random() * (high - low)

export class Nature {
  #mixer: Mixer
  #place: Grove
  #trees: Grove['nodes']
  #shore = new Array<number>(COMPASS).fill(Infinity)
  #turn = 0
  #probe = 0
  #count = 0
  #closed = 0
  #want = 0
  #roof = 0
  #metal = false
  #wood = 0
  #force = 0
  #gust = .5
  #push = .5
  #wait = { gust: 0, wave: 1, bird: 4, gull: 6, owl: 20, frog: 2 }

  constructor(mixer: Mixer, place: Grove) {
    this.#mixer = mixer
    this.#place = place
    this.#trees = place.nodes.filter(n => n.kind.by === 'wood')
  }

  // 時間がたったら、次の間を引いて true
  #due(name: 'gust' | 'wave' | 'bird' | 'gull' | 'owl' | 'frog', dt: number, low: number, high: number) {
    if ((this.#wait[name] -= dt) > 0) return false
    this.#wait[name] = some(low, high)
    return true
  }

  update(eye: Point & { yaw: number; pitch: number }, { rain, dust, force, night, way }: Air, dt: number) {
    const mixer = this.#mixer, place = this.#place
    // 調べもの。1コマに少しずつ
    this.#turn = (this.#turn + 1) % COMPASS
    this.#shore[this.#turn] = seaward(eye, this.#turn, place)
    if ((this.#probe -= dt) <= 0) {
      const { closed, under } = shelter(eye, place)
      this.#probe = PROBE
      this.#want = closed
      this.#roof = +!!under
      this.#metal = (under?.of?.grade ?? 0) >= METAL
    }
    if ((this.#count -= dt) <= 0) { this.#count = WOODS; this.#wood = woods(eye, this.#trees) }
    this.#closed += (this.#want - this.#closed) * (1 - Math.exp(-dt * 6))
    if (Math.abs(this.#want - this.#closed) < .003) this.#closed = this.#want
    mixer.hear(eye, eye.yaw, eye.pitch, this.#closed)

    // 風。数秒ごとに、強まったり弱まったりする
    this.#force += (force / GALE - this.#force) * (1 - Math.exp(-dt / 3))
    if (this.#due('gust', dt, 2, 7)) this.#push = Math.random()
    this.#gust += (this.#push - this.#gust) * (1 - Math.exp(-dt / 1.6))
    const blow = this.#force * (.45 + 1.1 * this.#gust), open = 1 - .45 * this.#wood
    mixer.ring('wind', { gain: 1.1 * blow ** 1.1 * open, cut: 500 + 5000 * blow, sky: true })
    mixer.ring('gale', { gain: .8 * ramp(blow, .62, 1.3) * (.6 + .4 * dust), sky: true })
    mixer.ring('leaves', { gain: 1.2 * (this.#wood * .9 + .07) * blow ** 1.3, sky: true })

    // 雨。外はそのまま、屋根の下は上からの音が勝つ
    mixer.ring('rain', { gain: .95 * rain, cut: 5000 + 15000 * rain, sky: true })
    mixer.ring(this.#metal ? 'tin' : 'roof', { gain: (this.#metal ? .8 : .6) * rain * this.#roof * (.35 + .65 * this.#closed), cut: 3000 + 12000 * rain })

    this.#sea(eye, dt)
    this.#ponds(eye, dt, night, rain)
    const calm = (1 - ramp(rain, .05, .5)) * (1 - ramp(dust, .05, .4)), dark = night ? ramp(Math.min(way, 1 - way) * DAWN, 0, 1) : 0, beach = Math.min(...this.#shore)
    mixer.ring('night', { gain: .3 * dark * calm * (.35 + .65 * ramp(beach, 15, 90)) * (1 - .4 * blow), sky: true })
    if (calm < .4) return
    if (this.#wood > .1 && !night && this.#due('bird', dt, 3, way < .25 ? 8 : 15)) this.#bird(eye)
    if (beach < 90 && !night && this.#due('gull', dt, 6, 22)) { const at = this.#off(eye, beach + some(5, 30), 14); for (let n = Math.ceil(some(0, 3)), t = 0; n--; t += some(.5, 1.4)) mixer.play('gull', { at, wait: t, sky: true }) }
    if (dark > .5 && this.#wood > .1 && this.#due('owl', dt, 25, 70)) { const a = some(0, Math.PI * 2), d = some(30, 75), x = eye.x + Math.sin(a) * d, z = eye.z + Math.cos(a) * d; mixer.play('owl', { at: { x, y: place.height(x, z) + 9, z }, sky: true, high: true }) }
  }

  // いちばん近い岸の方の、d m先の空
  #off(eye: Point, d: number, y: number): Point {
    const a = this.#shore.indexOf(Math.min(...this.#shore)) / COMPASS * Math.PI * 2 + some(-.5, .5)
    return { x: eye.x + Math.sin(a) * d, y, z: eye.z + Math.cos(a) * d }
  }

  // 遠くのとどろきはいつも、寄せる波は1回ずつ、岸の別々の所から
  #sea(eye: Point, dt: number) {
    const close = Math.min(...this.#shore), mixer = this.#mixer
    if (close === Infinity) return
    const side = this.#shore.filter(d => d < close + 40).length / COMPASS
    mixer.ring('sea', { gain: 1.05 * (.4 + .6 * side) * (1 - ramp(close, 60, 160)) / (1 + close / 28), cut: 900 + 9000 / (1 + close / 20), sky: true })
    if (!this.#due('wave', dt, 1.3, 3.8)) return
    const all = this.#shore.map((d, n) => ({ d: Math.max(3, d), n })).filter(s => s.d < 75), luck = Math.random() * all.reduce((t, s) => t + 1 / s.d, 0)
    let sum = 0
    const s = all.find(s => (sum += 1 / s.d) >= luck)
    if (!s) return
    const a = (s.n + some(-.5, .5)) / COMPASS * Math.PI * 2
    mixer.play('wave', { at: { x: eye.x + Math.sin(a) * s.d, y: .2, z: eye.z + Math.cos(a) * s.d }, gain: some(.7, 1.5) * (.8 + .5 * this.#force), sky: true })
  }

  #ponds(eye: Point, dt: number, night: boolean, rain: number) {
    for (const [n, p] of PONDS.entries()) {
      const out = ashore(p, eye.x, eye.z)
      if (out > 45) continue
      const x = p.at[0]!, z = p.at[1]!, t = Math.max(0, Math.min(1, 1 - Math.max(0, out) / Math.hypot(eye.x - x, eye.z - z))), at = { x: x + (eye.x - x) * t, y: p.level, z: z + (eye.z - z) * t }
      this.#mixer.ring('pond', { at, sky: true }, `pond${n}`)
      if (night && rain < .3 && this.#due('frog', dt, .5, 4)) { const a = some(0, Math.PI * 2); this.#mixer.play('frog', { at: { x: x + Math.sin(a) * p.wide[0]!, y: p.level, z: z + Math.cos(a) * p.wide[1]! }, gain: some(.4, 1), sky: true }) }
    }
  }

  // 近くの木のどれかで、1羽が鳴く
  #bird(eye: Point) {
    const near = this.#trees.filter(({ stages, stage }) => { const t = stages[stage], d = t ? Math.hypot(t.x - eye.x, t.z - eye.z) : 0; return d > 9 && d < 45 }), t = near[Math.floor(Math.random() * near.length)]?.stages[0]
    if (t) this.#mixer.play(SINGERS[Math.floor(Math.random() * SINGERS.length)]!, { at: { x: t.x, y: t.y + some(4, 8), z: t.z }, gain: some(.6, 1.1), sky: true, high: true })
  }
}
