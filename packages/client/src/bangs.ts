// 銃と弓の音。銃声 (遠いほど割れる音が消えて、ひびきが残る)、手元の装填と空撃ち、弾の当たった所、そばを通る弾。弾の動きは flying.ts、鳴らすのは mixer.ts。
import { along } from '#shared/shot.ts'
import type { Point } from '#shared/boxes.ts'
import { WEAPONS, ticks, weaponOf } from '#shared/hands.ts'
import type { Hands, Shot } from '#shared/protocol.ts'
import { broken } from '#shared/wear.ts'

export interface Sound { at?: Point; gain?: number; rate?: number; wait?: number }
interface Speaker { play(name: string, sound?: Sound): void }      // mixer.ts

// 武器 (weapons.json の並び) ごとの、撃つ音と、装填のどこ (0〜1) で何の音がするか。gun.ts の部品の動きに合わせる
const SOUNDS: { fire: string; load: [at: number, name: string][]; brass?: boolean }[] = [
  { fire: 'bow_loose', load: [[.4, 'nock']] },
  { fire: 'shotgun', load: [[.13, 'pipe_open'], [.52, 'shell_in'], [.76, 'pipe_shut']] },
  { fire: 'rifle', load: [[.15, 'mag_out'], [.75, 'mag_in'], [.87, 'bolt']], brass: true },
]
const SLUGS: Record<string, string> = { dirt: 'slug_dirt', grass: 'slug_dirt', sand: 'slug_dirt', gravel: 'slug_stone', stone: 'slug_stone', plank: 'slug_wood', plate: 'slug_metal', wade: 'slug_water' }      // 足もとの音の名前 (feet.ts) から
const OWN = .85, CLEAR = 40, GONE = 130      // 自分の銃声の大きさ。割れる音が弱まり始める距離と、ほとんど消える距離 (m)
const SPENT = .55, NEARBY = 12      // から薬きょうが落ちるまで (秒) と、聞こえる距離 (m)
const CLOSE = 4, FAST = 340, FLOCK = 3, SPAN = 50      // 弾の音がする近さ (m)、音の速さ。散弾は、SPAN ミリ秒の間に FLOCK 個まで鳴らす
const BOUNCE = .3      // 石と鉄で、弾がはねてうなる割合

export class Bangs {
  #mixer: Speaker
  #ground: (at: Point) => string
  #ear: Point = { x: 0, y: 0, z: 0 }
  #id = -1
  #weapon = -1
  #next = 0      // 今の装填で、次に鳴らす音の番号
  #drawn = false
  #recent = new Map<string, number[]>()

  // ground = 当たった所の、物の音の名前 (feet.ts)
  constructor(mixer: Speaker, ground: (at: Point) => string) { this.#mixer = mixer; this.#ground = ground }

  hear(ear: Point) { this.#ear = { x: ear.x, y: ear.y, z: ear.z } }

  fire(shot: Shot, owner: number, mine: boolean) {
    const { fire, brass } = SOUNDS[shot.weapon]!, at = { x: shot.x, y: shot.y, z: shot.z }, d = this.#far(at)
    if (mine) { this.#id = owner; this.#mixer.play(fire, { gain: OWN }) }
    else if (WEAPONS[shot.weapon]!.draw) this.#mixer.play(fire, { at })
    else {
      const k = Math.max(0, Math.min(1, (d - CLEAR) / (GONE - CLEAR)))
      if (k < 1) this.#mixer.play(fire, { at, gain: 1 - k })
      if (k) this.#mixer.play(`${fire}_far`, { at, gain: k })
    }
    if (brass && (mine || d < NEARBY)) this.#mixer.play('casing', { wait: SPENT, ...!mine && { at: { ...at, y: at.y - 1.5 } } })
  }

  // 自分の手。1刻みに1回。pressed = 引き金を今押した
  own(h: Hands, pressed: boolean) {
    const id = weaponOf(h), w = WEAPONS[id]
    if (id !== this.#weapon || !h.reload) this.#next = 0
    this.#weapon = id
    if (!w) { this.#drawn = false; return }
    const { load } = SOUNDS[id]!, done = h.reload ? 1 - h.reload / ticks(w.reload) : 0
    for (; h.reload && this.#next < load.length && load[this.#next]![0] <= done; this.#next++) this.#mixer.play(load[this.#next]![1])
    if (w.draw && h.draw && !this.#drawn) this.#mixer.play('bow_draw')
    this.#drawn = h.draw > 0
    const gun = h.belt[h.slot - 1]
    if (pressed && !w.draw && !h.reload && !h.wait && (!gun?.load || broken(gun))) this.#mixer.play('click')
  }

  // 弾が from から to へ飛んだ。いちばん近づいたのがこの間なら、そばを通る音。矢と散弾は、音より遅いので割れない
  pass(from: Point, to: Point, owner: number, speed: number) {
    if (owner === this.#id) return
    const e = this.#ear, x = to.x - from.x, y = to.y - from.y, z = to.z - from.z, t = ((e.x - from.x) * x + (e.y - from.y) * y + (e.z - from.z) * z) / (x * x + y * y + z * z || 1)
    if (t <= 0 || t > 1) return
    const at = along(from, to, t), name = speed > FAST ? 'zip' : 'swish'
    if (this.#far(at) < CLOSE && this.#few(name)) this.#mixer.play(name, { at })
  }

  // 弾が当たった。man = 人に。自分の弾が人に当たったかは、サーバーの返事 (struck) で鳴らす
  hit(at: Point, owner: number, weapon: number, man: boolean) {
    if (man) { if (owner !== this.#id && this.#few('flesh')) this.#mixer.play('flesh', { at }); return }
    const name = SLUGS[this.#ground(at)]!, arrow = !!WEAPONS[weapon]!.draw
    if (!this.#few('slug')) return
    if (arrow && name === 'slug_wood') this.#mixer.play('arrow_hit', { at })
    else this.#mixer.play(name, { at, ...arrow && { gain: .55, rate: 1.25 } })
    if (!arrow && (name === 'slug_stone' || name === 'slug_metal') && Math.random() < BOUNCE) this.#mixer.play('ricochet', { at })
  }

  // 自分の弾が人に当たった。頭は高い音
  struck(zone: number) { this.#mixer.play('flesh', { gain: .5, rate: zone === 2 ? 1.3 : 1 }) }
  // 自分が撃たれた
  hurt() { this.#mixer.play('flesh') }

  #far(at: Point) { const e = this.#ear; return Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z) }
  // 散弾で音が重なりすぎないように数える
  #few(name: string) {
    const now = performance.now(), all = (this.#recent.get(name) ?? []).filter(t => now - t < SPAN), ok = all.length < FLOCK
    if (ok) all.push(now)
    this.#recent.set(name, all)
    return ok
  }
}
