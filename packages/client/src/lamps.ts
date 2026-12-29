// まわりを照らす光。近い順に火3つと、銃口1つだけ。数はいつも同じにして (変わると材質を作り直して止まる)、消えている分と届かない所は計算しない。影は落とさない。
import { Color, PointLight, ShaderChunk, Vector3, Vector4 } from 'three'
import { GLIM } from './day.ts'

const MOST = 3, SEEN = 150, FADE = 3      // 照らす火の数、照らす距離 (m)、付くと消える速さ (1秒あたり)
const FIRE = new Color(0xffae62), POWER = 6.5, FAINT = .3      // 火の色と強さ、昼に残す割合
const FLASH = { color: 0xffc67a, power: 16, reach: 13, time: .07 }      // 銃口の光。time = 消えるまでの秒

// 消えている光と、届かない所を飛ばす
const INFO = 'getPointLightInfo( pointLight, geometryPosition, directLight );', LIT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'
const old = ShaderChunk.lights_fragment_begin
if (!(old.indexOf(INFO) > 0 && old.indexOf(LIT) > old.indexOf(INFO))) throw new Error('three の光の式が変わった')
ShaderChunk.lights_fragment_begin = old.replace(INFO, `if ( pointLight.color.r > 0. && distance( pointLight.position, geometryPosition ) < pointLight.distance ) { ${INFO}`).replace(LIT, `${LIT} }`)

// reach = 届く距離 (m)
export interface Fire { id: number; at: Vector3; reach: number }
interface Slot { fire: Fire | null; level: number }

// 海のように、自分で色を決める材質へ渡す。場所と届く距離、色と強さ
export const SPOTS = { value: Array.from({ length: MOST }, () => new Vector4(0, 0, 0, 1)) }, GLOWS = { value: Array.from({ length: MOST }, () => new Color(0)) }

// 炎のゆれ。真ん中が1
export const flicker = (now: number, id: number) => 1 + Math.sin(now * .011 + id) * .05 + Math.sin(now * .027 + id * 2) * .04 + Math.sin(now * .0043 + id * 3) * .05

export class Lamps {
  lights = Array.from({ length: MOST }, () => new PointLight(FIRE, 0, 1, 1))
  hands = this.lights.map(l => l.clone())      // 手の武器の場面の、同じ光。目を原点にする
  burst = new PointLight(FLASH.color, 0, FLASH.reach, 1)
  #slots: Slot[] = this.lights.map(() => ({ fire: null, level: 0 }))
  #flash = 0

  // 撃った。at = 銃口
  flash(at: Vector3) { this.burst.position.copy(at); this.#flash = FLASH.time }

  update(fires: Fire[], eye: Vector3, now: number, dt: number) {
    const dim = 1 - (1 - FAINT) * Math.min(1, GLIM.value.g), slots = this.#slots
    const near = fires.length ? fires.map(fire => ({ fire, far: fire.at.distanceTo(eye) })).filter(f => f.far < SEEN).sort((a, b) => a.far - b.far).slice(0, MOST).map(f => f.fire) : fires
    for (const fire of near) if (!slots.some(s => s.fire?.id === fire.id)) { const free = slots.find(s => !s.fire); if (free) free.fire = fire }
    slots.forEach((s, n) => {
      const light = this.lights[n]!, hand = this.hands[n]!, on = s.fire && near.find(f => f.id === s.fire!.id)
      s.level = Math.max(0, Math.min(1, s.level + (on ? dt : -dt) * FADE))
      if (on) s.fire = on
      else if (!s.level) s.fire = null
      light.intensity = hand.intensity = s.fire ? POWER * s.level * dim * flicker(now, s.fire.id) : 0
      GLOWS.value[n]!.copy(FIRE).multiplyScalar(light.intensity)
      if (!s.fire) return
      const { at, reach } = s.fire
      light.position.copy(at)
      hand.position.copy(at).sub(eye)
      light.distance = hand.distance = reach
      SPOTS.value[n]!.set(at.x, at.y, at.z, reach)
    })
    this.burst.intensity = FLASH.power * dim * this.#flash / FLASH.time
    this.#flash = Math.max(0, this.#flash - dt)
  }
}
