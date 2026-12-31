// 自分の手に見える武器と道具。壁にめりこまないよう、別の場面として上から重ねて描く。構え、反動、装填、弓の引き、道具の振り、灯り。
import { Euler, MathUtils, Mesh, PerspectiveCamera, Quaternion, Scene, Vector3, Float32BufferAttribute, type Object3D } from 'three'
import { WEAPONS, heldOf, ticks, toolOf, type Tool } from '#shared/hands.ts'
import { lampOf, litOf } from '#shared/lamp.ts'
import { useOf, useTime } from '#shared/use.ts'
import { BUTTON, TICK, type Me } from '#shared/protocol.ts'
import { light as kindled } from './glow.ts'
import type { Cast } from '#shared/fish.ts'
import type { Model } from './models.ts'
import { skylight, sunlight } from './day.ts'

// 目から見た置き場所 (右、上、前後) と傾き。aim は狙ったとき。pull = 弓を引く長さ、mag = 装填で動く部品と動く向き
interface Pose { hip: number[]; aim: number[]; roll: number[]; pull?: number; mag?: [string, number, number]; kick: number }
const POSES: Pose[] = [
  { hip: [.13, -.2, -.5], aim: [.045, -.065, -.45], roll: [-.5, -.32], pull: .42, kick: .02 },
  { hip: [.16, -.2, -.34], aim: [0, -.112, -.26], roll: [0, 0], mag: ['Barrel', 0, -.09], kick: .1 },
  { hip: [.16, -.2, -.34], aim: [0, -.117, -.26], roll: [0, 0], mag: ['Magazine', -.2, .03], kick: .045 },
]
const FLASH = .045      // 銃口が光る秒
// 道具の振り。[場所の右、上、前後、傾きの前後、左右、ひねり]。持つ、振りかぶる、当たる
const REST = [.23, -.3, -.5, -.22, .1, .1], HIGH = [.25, -.16, -.4, .55, -.3, -.1], DOWN = [.07, -.2, -.6, -1.15, .3, .15]

const TORCH = [.3, -.3, -.56, -.12, .08, -.1], TUBE = [.17, -.13, -.36, .04, .06, .06]      // たいまつと懐中電灯の持ち方

// 釣りざお。持つ、振りかぶる、投げる、糸を出して待つ
const HOLD = [.2, -.3, -.42, .34, .1, 0], BACK = [.2, -.12, -.3, 1.35, .1, 0], THROW = [.14, -.3, -.6, -.1, .05, 0], WAIT = [.18, -.31, -.46, .2, .08, 0], TUG = .05      // TUG = 魚が引く分 (ラジアン)
// 電線の束。持つ、引く、差す
const COIL = [[.2, -.19, -.6, .08, -.3, .12], [.2, -.17, -.54, .2, -.3, .12], [.13, -.15, -.72, -.1, -.2, .1]]

export class Gun {
  scene = new Scene()
  camera = new PerspectiveCamera(55, 1, .01, 5)
  muzzle = new Vector3()      // 目から見た銃口 (世界の向き)
  #models: Model[]
  #ends: Vector3[]
  #strings = new Map<Mesh, Float32Array>()
  #light: Object3D
  #shown = -1
  #aim = 0
  #kick = 0
  #lower = 1      // 持ちかえで下げている分
  #flash = 0
  #walk = 0
  #pull = 0
  #swing = 0      // 振り始めてからの秒
  #wait = 0      // 釣り糸を出している構えの割合

  constructor(models: Model[], ends: number[][], light: Object3D) {
    this.#models = models
    this.#ends = ends.map(e => new Vector3(...e))
    this.#light = light
    light.visible = false
    this.scene.add(sunlight(), skylight(2.6), light)
    for (const { near, parts } of models) {
      near.visible = false
      this.scene.add(near)
      const s = parts.String
      if (s instanceof Mesh) {
        // 弦は点を動かして曲げるので、細かい数に直しておく
        const p = s.geometry.attributes.position, base = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) base.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
        s.geometry.setAttribute('position', new Float32BufferAttribute(base.slice(), 3))
        this.#strings.set(s, base)
      }
    }
  }

  fire(weapon: number) {
    this.#kick = 1
    if (!WEAPONS[weapon]!.draw) this.#flash = FLASH
  }

  // 目の角度に合わせて置く。zoom = 狙いぐあい (0〜1) を返す
  update(me: Me, look: Quaternion, buttons: number, dt: number, cast?: Cast) {
    const id = heldOf(me.hands), tool = toolOf(me.hands), { hands } = me
    if (id !== this.#shown) {
      if (this.#shown >= 0) this.#models[this.#shown]!.near.visible = false
      this.#shown = id
      this.#lower = 1
      this.#kick = this.#pull = this.#swing = 0
    }
    if (id < 0) { this.#light.visible = false; return this.#aim = 0 }      // 武器を持っていない
    const use = useOf(hands)
    if (use) return this.#taste(this.#models[id]!.near, hands.draw / useTime(use), me, look, dt)
    const lamp = lampOf(hands)
    if (lamp) { kindled(this.#models[id]!.near, litOf(hands), performance.now(), 0); return this.#carry(this.#models[id]!.near, lamp.beam ? TUBE : TORCH, me, look, dt) }
    if (tool?.rod) return this.#angle(this.#models[id]!, tool, me, look, dt, cast)
    if (tool) return this.#wield(this.#models[id]!.near, tool, me, look, dt, tool.wire ? COIL : undefined)
    const w = WEAPONS[id]!, pose = POSES[id]!, { near, parts } = this.#models[id]!
    near.visible = me.hp > 0
    const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed)), fast = Math.hypot(me.vx, me.vz)
    this.#aim = ease(this.#aim, buttons & BUTTON.aim && !hands.reload ? 1 : 0, 14)
    this.#lower = ease(this.#lower, 0, 9)
    this.#kick = ease(this.#kick, 0, 13)
    this.#walk += me.ground ? fast * dt * 2.2 : 0
    this.#flash -= dt
    const a = this.#aim, away = 1 - a, load = hands.reload ? 1 - hands.reload / ticks(w.reload) : 0, dip = Math.sin(Math.PI * Math.min(1, load * 1.02)) ** .6 || 0
    const [x, y, z] = pose.hip.map((v, k) => v + (pose.aim[k]! - v) * a) as [number, number, number], bob = Math.min(1, fast / 5.5) * (.25 + away * .75)
    // 弓は、つがえる動きだけ。銃は、傾けて弾倉か筒を動かす
    const tilt = pose.pull ? dip * .3 : dip
    near.position.set(x + Math.cos(this.#walk) * .012 * bob, y - Math.abs(Math.sin(this.#walk)) * .014 * bob - this.#lower * .35 - tilt * .05, z + this.#kick * pose.kick).applyQuaternion(look)
    near.quaternion.copy(look).multiply(TURN.setFromEuler(ANGLE.set(this.#kick * pose.kick * 1.6 - this.#lower * .9 + tilt * .35, away * .04 + tilt * .25, pose.roll[0]! + (pose.roll[1]! - pose.roll[0]!) * a + tilt * .45)))
    if (pose.mag) {
      const [name, down, back] = pose.mag, o = parts[name]!, out = MathUtils.smoothstep(load, .15, .35) * (1 - MathUtils.smoothstep(load, .6, .8))
      o.userData.home ??= o.position.clone()
      o.position.copy(o.userData.home).add(SHIFT.set(0, down * out, back * out))
    }
    if (pose.pull) this.#bend(parts, pose.pull, hands.draw / ticks(w.draw!.full), hands.reload ? load : hands.belt[hands.slot - 1]?.load ? 1 : 0, dt)      // 矢が無ければ、つがえない
    this.camera.quaternion.copy(look)
    near.updateMatrixWorld()
    this.muzzle.copy(this.#ends[id]!).applyMatrix4(near.matrixWorld)
    this.#light.visible = this.#flash > 0 && near.visible
    this.#light.position.copy(this.muzzle)
    this.#light.quaternion.copy(look)
    this.#light.scale.setScalar(.7 + Math.random() * .6)
    return a
  }

  // 灯り。歩くとゆれるだけ
  #carry(near: Object3D, p: number[], me: Me, look: Quaternion, dt: number) {
    const fast = Math.hypot(me.vx, me.vz), bob = Math.min(1, fast / 5.5)
    this.#lower *= Math.exp(-dt * 9)
    this.#walk += me.ground ? fast * dt * 2.2 : 0
    near.visible = me.hp > 0
    near.position.set(p[0]! + Math.cos(this.#walk) * .012 * bob, p[1]! - Math.abs(Math.sin(this.#walk)) * .014 * bob - this.#lower * .4, p[2]!).applyQuaternion(look)
    near.quaternion.copy(look).multiply(TURN.setFromEuler(ANGLE.set(p[3]!, p[5]!, p[4]!)))
    this.camera.quaternion.copy(look)
    this.#light.visible = false
    return this.#aim = 0
  }

  // 釣りざお。針のひもはいつも真下に下がり、投げている間は、ひもも浮きも海にある (casts.ts)
  #angle({ near, parts }: Model, tool: Tool, me: Me, look: Quaternion, dt: number, cast?: Cast) {
    this.#wait += ((cast ? 1 : 0) - this.#wait) * (1 - Math.exp(-dt * 8))
    const rest = HOLD.map((v, n) => v + (WAIT[n]! - v) * this.#wait)
    if (cast?.bite) rest[3]! += TUG * (Math.sin(performance.now() * .03) - 1.5)
    this.#wield(near, tool, me, look, dt, [rest, BACK, THROW])
    const { Hook: hook, Float: float } = parts as { Hook: Object3D; Float: Object3D }, tip = hook.position
    const drop: Vector3 = float.userData.drop ??= float.position.clone().sub(tip)
    for (const o of [hook, float]) { o.visible = !cast; o.quaternion.copy(near.quaternion).invert() }
    float.position.copy(drop).applyQuaternion(float.quaternion).add(tip)
    near.updateMatrixWorld()
    this.muzzle.copy(tip).applyMatrix4(near.matrixWorld)
    return 0
  }

  // 道具。当たる刻みに、ちょうど振り下ろしきる
  #wield(near: Object3D, { wait, strike }: Tool, me: Me, look: Quaternion, dt: number, [rest, high, down] = [REST, HIGH, DOWN] as number[][]) {
    const { draw } = me.hands, back = strike * .55, t = this.#swing = draw ? Math.max((draw - 1) / TICK, Math.min((draw + 1) / TICK, this.#swing + dt)) : 0
    this.#lower *= Math.exp(-dt * 9)
    this.#walk += me.ground ? Math.hypot(me.vx, me.vz) * dt * 2.2 : 0
    const mix = (a: number[], b: number[], k: number) => a.map((v, n) => v + (b[n]! - v) * k)
    const p = t < back ? mix(rest!, high!, MathUtils.smoothstep(t, 0, back)) : t < strike ? mix(high!, down!, ((t - back) / (strike - back)) ** 2) : mix(down!, rest!, MathUtils.smoothstep(t, strike + .12, wait * .95))
    const bob = Math.min(1, Math.hypot(me.vx, me.vz) / 5.5)
    near.visible = me.hp > 0
    near.position.set(p[0]! + Math.cos(this.#walk) * .012 * bob, p[1]! - Math.abs(Math.sin(this.#walk)) * .014 * bob - this.#lower * .4, p[2]!).applyQuaternion(look)
    near.quaternion.copy(look).multiply(TURN.setFromEuler(ANGLE.set(p[3]!, p[5]!, p[4]!)))
    this.camera.quaternion.copy(look)
    this.#light.visible = false
    return this.#aim = 0
  }

  // 食べ物、水、包帯。使っている間、口もとへ寄せて傾け、小さくゆらす
  #taste(near: Object3D, t: number, me: Me, look: Quaternion, dt: number) {
    this.#lower *= Math.exp(-dt * 9)
    this.#pull += ((t ? 1 : 0) - this.#pull) * (1 - Math.exp(-dt * 9))
    this.#walk += me.ground ? Math.hypot(me.vx, me.vz) * dt * 2.2 : 0
    const k = this.#pull, bob = Math.min(1, Math.hypot(me.vx, me.vz) / 5.5) * (1 - k), shake = Math.sin(t * 24) * k
    near.visible = me.hp > 0
    near.position.set(.2 - .13 * k + Math.cos(this.#walk) * .012 * bob, -.145 + .02 * k + shake * .008 - Math.abs(Math.sin(this.#walk)) * .014 * bob - this.#lower * .3, -.48 + .1 * k).applyQuaternion(look)
    near.quaternion.copy(look).multiply(TURN.setFromEuler(ANGLE.set(.15 + (.55 + shake * .08) * k, -.4, -.1)))
    this.camera.quaternion.copy(look)
    this.#light.visible = false
    return this.#aim = 0
  }

  // 弦を真ん中から引き、矢を一緒に下げる。放つと弦だけ戻り、次の矢を下からつがえる
  #bend(parts: Record<string, Object3D>, pull: number, drawn: number, ready: number, dt: number) {
    this.#pull += (drawn - this.#pull) * (1 - Math.exp(-dt * (drawn ? 22 : 60)))
    const arrow = parts.Arrow!, string = parts.String as Mesh, base = this.#strings.get(string)!, p = string.geometry.attributes.position!, k = this.#pull * pull / string.scale.z
    for (let i = 0; i < p.count; i++) p.setZ(i, base[i * 3 + 2]! + k * Math.max(0, 1 - Math.abs(base[i * 3 + 1]!)))
    p.needsUpdate = true
    arrow.userData.home ??= arrow.position.clone()
    arrow.visible = ready > .45
    arrow.position.copy(arrow.userData.home).add(SHIFT.set(0, 0, this.#pull * pull + (1 - MathUtils.smoothstep(ready, .45, .95)) * .3))
  }
}
const TURN = new Quaternion(), ANGLE = new Euler(0, 0, 0, 'YXZ'), SHIFT = new Vector3()
