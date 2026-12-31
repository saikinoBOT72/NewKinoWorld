// まわりを照らす光。近い順に火3つと、懐中電灯2つと、銃口1つだけ。数はいつも同じにして (変わると材質を作り直して止まる)、消えている分と届かない所は計算しない。影は落とさない。
import { Color, PointLight, ShaderChunk, SpotLight, Vector3, Vector4 } from 'three'
import { GLIM } from './day.ts'

const MOST = 3, SEEN = 150, FADE = 3      // 照らす火の数、照らす距離 (m)、付くと消える速さ (1秒あたり)
const FIRE = new Color(0xffae62), POWER = 6.5, FAINT = .3      // 火の色と強さ、昼に残す割合
const FEW = 2, COOL = new Color(0xfff0d2), SNAP = 14, SOFT = .55, THIN = .5, SPILL = .3      // 懐中電灯の数、色、付くと消える速さ、ふちのぼけ、遠くで弱まる割合、手元にもれる光の強さ
const FLASH = { color: 0xffc67a, power: 16, reach: 13, time: .07 }      // 銃口の光。time = 消えるまでの秒

// 消えている光と、届かない所を飛ばす
const LIT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
let chunk = ShaderChunk.lights_fragment_begin
for (const [name, info] of [['pointLight', 'getPointLightInfo( pointLight, geometryPosition, directLight );'], ['spotLight', 'getSpotLightInfo( spotLight, geometryPosition, directLight );']] as const) {
  const from = chunk.indexOf(info), to = chunk.indexOf(LIT, from) + LIT.length
  if (from < 0 || to < LIT.length) throw new Error('three の光の式が変わった')
  chunk = `${chunk.slice(0, from)}if ( ${name}.color.r > 0. && distance( ${name}.position, geometryPosition ) < ${name}.distance ) { ${chunk.slice(from, to)} }${chunk.slice(to)}`
}
ShaderChunk.lights_fragment_begin = chunk

// reach = 届く距離 (m)、power = 強さ (無ければ施設の火)、still = ゆれない (電気の灯り)
export interface Fire { id: number; at: Vector3; reach: number; power?: number; still?: boolean }
// 懐中電灯。way = 照らす向き、wide = 照らす幅の半分 (ラジアン)
export interface Beam { id: number; at: Vector3; reach: number; power: number; way: Vector3; wide: number }
interface Slot<T> { fire: T | null; level: number }

// 海のように、自分で色を決める材質へ渡す。場所と届く距離、色と強さ。懐中電灯は、向きと幅のコサインも
const spots = (count: number) => ({ value: Array.from({ length: count }, () => new Vector4(0, 0, 0, 1)) }), glows = (count: number) => ({ value: Array.from({ length: count }, () => new Color(0)) })
export const SPOTS = spots(MOST), GLOWS = glows(MOST), BEAMS = spots(FEW), AIMS = spots(FEW), SHINES = glows(FEW)

// 炎のゆれ。真ん中が1
export const flicker = (now: number, id: number) => 1 + Math.sin(now * .011 + id) * .05 + Math.sin(now * .027 + id * 2) * .04 + Math.sin(now * .0043 + id * 3) * .05

export class Lamps {
  lights = Array.from({ length: MOST }, () => new PointLight(FIRE, 0, 1, 1))
  hands = this.lights.map(l => l.clone())      // 手の武器の場面の、同じ光。目を原点にする
  burst = new PointLight(FLASH.color, 0, FLASH.reach, 1)
  beams = Array.from({ length: FEW }, () => new SpotLight(COOL, 0, 1, .4, SOFT, THIN))      // 向きの印 (target) も場面に入れる
  spill = new PointLight(COOL, 0, 2, 1)      // 手の武器の場面で、自分の懐中電灯を見せる
  #fires: Slot<Fire>[] = this.lights.map(() => ({ fire: null, level: 0 }))
  #beams: Slot<Beam>[] = this.beams.map(() => ({ fire: null, level: 0 }))
  #flash = 0

  // 撃った。at = 銃口
  flash(at: Vector3) { this.burst.position.copy(at); this.#flash = FLASH.time }

  update(fires: Fire[], eye: Vector3, now: number, dt: number, beams: Beam[] = []) {
    const dim = 1 - (1 - FAINT) * Math.min(1, GLIM.value.g)
    share(this.#fires, fires, eye, dt * FADE)
    share(this.#beams, beams, eye, dt * SNAP)
    this.#fires.forEach(({ fire, level }, n) => {
      const light = this.lights[n]!, hand = this.hands[n]!
      light.intensity = hand.intensity = fire ? (fire.power ?? POWER) * level * dim * (fire.still ? 1 : flicker(now, fire.id)) : 0
      GLOWS.value[n]!.copy(FIRE).multiplyScalar(light.intensity)
      if (!fire) return
      const { at, reach } = fire
      light.position.copy(at)
      hand.position.copy(at).sub(eye)
      light.distance = hand.distance = reach
      SPOTS.value[n]!.set(at.x, at.y, at.z, reach)
    })
    this.#beams.forEach(({ fire, level }, n) => {
      const light = this.beams[n]!
      light.intensity = fire ? fire.power * level * dim : 0
      SHINES.value[n]!.copy(COOL).multiplyScalar(light.intensity)
      if (!fire) return
      const { at, reach, way, wide } = fire
      light.position.copy(at)
      light.target.position.copy(at).add(way)
      Object.assign(light, { distance: reach, angle: wide })
      BEAMS.value[n]!.set(at.x, at.y, at.z, reach)
      AIMS.value[n]!.set(way.x, way.y, way.z, Math.cos(wide))
    })
    const mine = this.#beams.find(b => b.fire && b.fire.at.distanceTo(eye) < 1)
    this.spill.intensity = mine ? SPILL * mine.level * dim : 0
    if (mine) this.spill.position.copy(mine.fire!.at).sub(eye).multiplyScalar(.3).setY(.2)
    this.burst.intensity = FLASH.power * dim * this.#flash / FLASH.time
    this.#flash = Math.max(0, this.#flash - dt)
  }
}

// 近い順に光を割り当てる。付くときも消えるときも、step ずつ変わる
function share<T extends { id: number; at: Vector3 }>(slots: Slot<T>[], all: T[], eye: Vector3, step: number) {
  const near = all.length ? all.map(fire => ({ fire, far: fire.at.distanceTo(eye) })).filter(f => f.far < SEEN).sort((a, b) => a.far - b.far).slice(0, slots.length).map(f => f.fire) : all
  for (const fire of near) if (!slots.some(s => s.fire?.id === fire.id)) { const free = slots.find(s => !s.fire); if (free) free.fire = fire }
  for (const s of slots) {
    const on = s.fire && near.find(f => f.id === s.fire!.id)
    s.level = Math.max(0, Math.min(1, s.level + (on ? step : -step)))
    if (on) s.fire = on
    else if (!s.level) s.fire = null
  }
}
