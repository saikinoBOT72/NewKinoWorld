// 人が置いた施設を描く。近いと細かい形、遠いと軽い形。火は、付いている間だけ見えて、まわりを照らす (lamps.ts)。おけと釜は、水面がたまった分だけ上がる。畑は、ぬれた土が水の減った分だけ沈み、株が育ち、まいた肥料は効き目が残る間だけ見える。堆肥箱は、中身の山が高くなる。魚とりのかごは、とれた魚とえさが、ある間だけ見える。鍋の具は、水面に浮く。解体機は、動いている間、歯が回ってふるえる。発電機も、ベルトの車が回り、灯りがつく。電気の水くみは、電気が来ている間、モーターの羽根が回って灯りがつき、水位の管の水が伸び縮みする。電気の炉は、電気が来ている間、戸の窓とふたのすき間と電極の根元が光る。太陽の発電板は、日が当たって電気が出ている間、箱の灯りがつく。風車も同じで、頭と羽根が動く (mill.ts)。石油のくみ上げ機は、首が上下する (jack.ts)。電池は、残りの分だけ針がふれ、電気が出入りしている間、灯りがつく。スイッチは、取っ手が上がると入り、電気が来ると小さな灯りがつく。時計は、つまみが残りの分だけ回り、0へ戻る。踏み板は、乗ると沈む。
import { type BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3, type Material, type MeshLambertMaterial } from 'three'
import { FULL, KINDS, drawOf, isStation, kindOf, modelOf as nameOf, type Station } from '#shared/station.ts'
import { IDLE, limbs } from '#shared/opener.ts'
import type { Piece } from '#shared/piece.ts'
import { ITEMS } from '#shared/items.ts'
import type { Store } from '#shared/store.ts'
import { CROPS, RICH, sproutOf } from '#shared/plot.ts'
import { clock } from './air.ts'
import { chill, glowOf } from './glow.ts'
import { flicker, type Fire } from './lamps.ts'
import { ARMS, Jack } from './jack.ts'
import { Mill, TOP } from './mill.ts'
import type { Model } from './models.ts'
import { merge } from './shapes.ts'

const CLOSE = 12, TINY = .0016, HOT = [.95, .78, .55] as const      // 細かい形で見せる距離 (m)、描かない小ささ (1m先での m)、炎の色に掛ける明るさ
const FIRE = /^Fire(_|$)/, WATER = /_Water$/, BRINE = /_Brine$/, ROLL = /^(Roller_|Pulley$)/, SPIN = .006, SHAKE = .003, TWIST = 2.4, LOW = .3, LEVER = 'Lever', THROW = [1.7, -.25] as const, DIAL = 'Dial', MARK = Math.PI / 4.5, REST = Math.PI / 4, LIMB = /^(Arm|Rail)$/, TREAD = 'Tread', SINK = .016, NEEDLE = /^Needle/, SWAY = Math.PI / 3      // 炎と、真水と海水の水面 (かごは、とれた魚とえさ、鍋は、水と具) と、回る部品の名前、回る速さ (1ミリ秒のラジアン)、ふるえ (m)、株ごとに回す向き (ラジアン)、堆肥箱の中身がいちばん低いときの割合、スイッチの取っ手の名前と、切るときと入れるときの向き (ラジアン)、時計のつまみの名前と、1分の目盛りと、0を指す向き (ラジアン)、踏み板の沈む板の名前と、沈む深さ (m)、電池の残りの針の名前と、真ん中からふれる幅 (ラジアン)
interface Shape { lods: BufferGeometry[]; cold: BufferGeometry[]; idle?: BufferGeometry[]; fire: BufferGeometry[]; waters: BufferGeometry[][]; rolls: Mesh[]; whole?: BufferGeometry; top?: [Group, Group] }      // whole = 風車の頭と羽根や、くみ上げ機の首や、電池の針も付いた形、top = その頭と羽根か、首と腕、 lods = 動いている形、cold = 止まった形、idle = 入れてあるが電気の来ないスイッチ、fire = 別になっている炎、waters = 別になっている真水と海水の水面 (畑はぬれた土)、rolls = 別になっている回る部品
interface One { station: Station; root: Group; body: Mesh; flame: Mesh | null; waters: { mesh: Mesh; lods: BufferGeometry[] }[]; rolls: Mesh[]; mill: Mill | Jack | null; radius: number }

export class Sites {
  group = new Group()
  fires: Fire[] = []      // 燃えている施設
  doorOf: (s: Station) => { p: Piece; angle: number } | undefined = () => undefined      // 扉開けが動かす扉と、いまの角度
  way = 0      // 風の来る向き (wind.ts)
  #shapes: Shape[]
  #turns: ConstructorParameters<typeof Mill>[4] = new Map()
  #crops: BufferGeometry[][][]      // 作物の、段階ごとの形
  #heap: BufferGeometry[]      // まいた肥料
  #all: One[] = []
  #dials = new Map<number, { left: number; since: number }>()      // 時計ごとの、残りの分と、その分に入った時
  #material: Material
  #black = new MeshBasicMaterial({ side: DoubleSide })
  #blaze: Material
  #built: object | null = null

  // modelOf = モデルの名前から。material = 汚れを付けた材質、colors = 色見本のある材質
  constructor(modelOf: (id: string) => Model, material: Material, colors: MeshLambertMaterial) {
    this.#material = material
    this.#blaze = blaze(colors)
    const glows = glowOf(colors)
    const both = (m: string) => { const { near, far } = modelOf(m); return [merge(near, 0), merge(far, 1)] }
    this.#crops = CROPS.map(c => c.models.map(both))
    this.#heap = both(ITEMS[RICH.item]!.model!)
    this.#shapes = KINDS.map(kind => {
      const { near, far } = modelOf(nameOf(kind))
      if (kind.switch) { const [off, on] = THROW.map(turn => [near, far].map((g, lod) => merge(pick(g, n => turn === THROW[0] || n !== DIAL, turn), lod))) as [BufferGeometry[], BufferGeometry[]], dim = (g: BufferGeometry) => chill(g, glows); return { lods: on, cold: off.map(dim), idle: on.map(dim), fire: [], waters: [[], []], rolls: near.children.filter((o): o is Mesh => o.name === DIAL) } }
      const some = (ok: (name: string) => boolean) => [near, far].flatMap((g, lod) => { const one = pick(g, ok); return one.children.length ? merge(one, lod) : [] })
      if (kind.wind ?? kind.well) { const lods = some(n => !(kind.well ? ARMS : TOP).test(n)); return { lods, cold: lods.map(g => chill(g, glows)), fire: [], waters: [[], []], rolls: [], whole: merge(near, 0), top: [near, far] } }
      if (kind.cell) { const lods = some(n => !NEEDLE.test(n)); return { lods, cold: lods.map(g => chill(g, glows)), fire: [], waters: [[], []], rolls: near.children.filter((o): o is Mesh => NEEDLE.test(o.name)), whole: merge(near, 0) } }
      const whole = some(n => ![FIRE, WATER, BRINE].some(r => r.test(n))), rolls = near.children.filter((o): o is Mesh => (kind.opener ? LIMB : ROLL).test(o.name))
      return { lods: rolls.length ? some(n => !FIRE.test(n) && !ROLL.test(n) && !LIMB.test(n)) : whole, cold: kind.opener ? some(n => !LIMB.test(n)).map(g => chill(g, glows)) : kind.light || kind.power || kind.sun || kind.tub?.draw ? whole.map(g => chill(g, glows)) : whole, fire: some(n => FIRE.test(n)), waters: [WATER, BRINE].map(r => some(n => r.test(n))), rolls }
    })
  }

  get shapes() { return this.#shapes.map(s => s.whole ?? s.cold[0]!) }      // 種類ごとの、細かい形
  // 変わっていれば作り直して true
  sync(all: Store[], built: object): boolean {
    if (built === this.#built) return false
    this.#built = built
    this.group.clear()
    this.fires = []
    this.#all = all.filter(isStation).map(station => {
      const { cold, fire, waters: wet, rolls: teeth } = this.#shapes[station.kind]!, root = new Group(), body = new Mesh(faceOf(this.#shapes[station.kind]!, station)[0], this.#material), dark = new Mesh(cold[1], this.#black), { light, tub, still, plot, compost, trap, pot } = kindOf(station)
      const flame = fire[0] ? new Mesh(fire[0], this.#blaze) : null
      const waters = [station.level, station.brine].flatMap((level, n) => {
        if (!level || !wet[n]![0]) return []
        const mesh = new Mesh(wet[n]![0], this.#material)
        mesh.receiveShadow = true
        if (compost) mesh.scale.y = LOW + (1 - LOW) * level / FULL; else if (tub?.tube) { mesh.scale.y = level / FULL; mesh.position.y = tub.tube * (1 - level / FULL) } else if (!trap) mesh.position.y = ((pot ? station.level : level) / FULL - 1) * (tub ?? still ?? plot ?? pot)!.deep      // 鍋の具は、水に浮く
        root.add(mesh)
        return { mesh, lods: wet[n]! }
      })
      if (plot) [...plot.spots, plot.heap].forEach(([x, y, z], n) => {
        const heap = n === plot.spots.length, sprout = heap ? null : sproutOf(station, n)
        if (!sprout && !(heap && station.rich)) return
        const lods = sprout ? this.#crops[sprout.crop]![sprout.stage]! : this.#heap, mesh = new Mesh(lods[0], this.#material), dark = new Mesh(lods[1], this.#black)
        mesh.receiveShadow = dark.castShadow = true
        dark.layers.set(1)
        for (const m of [mesh, dark]) { m.position.set(x!, y!, z!); m.rotation.y = (station.id + n) * TWIST; root.add(m) }
        waters.push({ mesh, lods })
      })
      body.receiveShadow = true
      dark.castShadow = true
      dark.layers.set(1)      // 影だけの形 (sun.ts)
      if (flame) root.add(flame)
      const rolls = station.lit || kindOf(station).opener || kindOf(station).cell ? teeth.map(t => { const r = t.clone(); r.material = this.#material; r.receiveShadow = true; root.add(r); return r }) : []
      const top = this.#shapes[station.kind]!.top, mill = top ? new (kindOf(station).well ? Jack : Mill)(...top, this.#material, this.#black, this.#turns) : null
      if (mill) root.add(mill.group)
      root.add(body, dark)
      root.position.set(station.x, station.y, station.z)
      root.rotation.y = station.turn * Math.PI / 2
      this.group.add(root)
      if (station.lit && light) { root.updateMatrixWorld(); this.fires.push({ id: station.id, reach: light[0]!, power: light[3], still: !!drawOf(station), at: root.localToWorld(new Vector3(light[4] ?? 0, light[1], light[2])) }) }
      body.geometry.computeBoundingSphere()
      return { station, root, body, flame, waters, rolls, mill, radius: body.geometry.boundingSphere!.radius }
    })
    return true
  }

  // 時計のつまみの向き。知らせは1分ごとなので、間はなめらかに戻す
  #turn({ id, brine: left }: Station, now: number) {
    const old = this.#dials.get(id), one = old?.left === left ? old : { left, since: old?.left && left > old.left ? old.since : now }      // 足したときは、今の分の途中のまま
    this.#dials.set(id, one)
    return REST - (left && left - Math.min(1, (now - one.since) / 60000)) * MARK
  }

  // 扉開けの腕と溝の鉄を、扉の動きに合わせる。扉が無ければ、腕は壁にそう
  #bend(s: Station, rolls: Mesh[], seen: boolean) {
    const door = seen ? this.doorOf(s) : undefined, all = door && limbs(s, door.p, door.angle)
    for (const r of rolls) {
      const arm = r.name === 'Arm', at = arm ? all?.arm : all?.rail
      r.visible = seen && (arm || !!at)
      if (at) { r.position.x = at.x; r.position.z = at.z }
      r.rotation.y = at?.turn ?? IDLE
    }
  }

  update(eye: Vector3, now: number) {
    for (const { station: s, root, body, flame, waters, rolls, mill, radius } of this.#all) {
      const far = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z), { fire } = this.#shapes[s.kind]!, lod = far < CLOSE ? 0 : 1
      body.visible = radius > TINY * far
      body.geometry = faceOf(this.#shapes[s.kind]!, s)[lod]!
      if (mill) { mill.update(s, this.way, now, lod, body.visible); continue }
      if (kindOf(s).switch) { const turn = this.#turn(s, now); for (const r of rolls) { r.visible = body.visible; r.rotation.z = turn }; continue }
      if (kindOf(s).cell) { for (const r of rolls) { r.visible = body.visible && !lod; r.rotation.z = SWAY * (1 - s.sprouts / 50) }; continue }
      if (kindOf(s).opener) { this.#bend(s, rolls, body.visible); continue }
      if (rolls.length && !kindOf(s).tub) root.position.y = s.y + Math.sin(now * .09) * SHAKE
      rolls.forEach((r, n) => { r.visible = body.visible; r.rotation.x = now * SPIN * (n % 2 ? -1 : 1) })
      for (const { mesh, lods } of waters) { const g = lods[lod]; mesh.visible = body.visible && !!g; if (g) mesh.geometry = g }      // 遠くで消える小さい部品もある
      if (!flame) continue
      const beat = flicker(now, s.id)
      flame.visible = s.lit && body.visible
      flame.geometry = fire[lod]!
      flame.scale.set(2 - beat, beat, 2 - beat)
    }
  }
}

const faceOf = ({ lods, cold, idle }: Shape, s: Station) => !s.lit ? cold : idle && !s.level ? idle : lods      // 今の形

// 名前で選んだ部品だけ。turn = スイッチの取っ手の向き
function pick(from: Group, ok: (name: string) => boolean, turn = 0) {
  const g = new Group()
  for (const o of from.children) if (ok(o.name)) { const c = o.clone(); if (c.name === LEVER) c.rotation.x = turn; if (c.name === DIAL) c.rotation.z = REST; if (c.name === TREAD && turn === THROW[1]) c.position.y -= SINK; g.add(c) }
  g.updateMatrixWorld(true)
  return g
}

// 炎。光を受けず、自分の色で光る。先のほうほど、ゆれてねじれる
function blaze({ emissiveMap: map }: MeshLambertMaterial) {
  const m = new MeshBasicMaterial({ map, side: DoubleSide })
  m.color.setRGB(...HOT)
  m.onBeforeCompile = s => {
    s.uniforms.clock = clock
    s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float tip = max(0., position.y - .15), beat = clock * 7. - position.y * 9. + modelMatrix[3].x + modelMatrix[3].z;
      transformed.xz += vec2(sin(beat), cos(beat * .83 + position.x * 6.)) * tip * .16;
      transformed.y += tip * .22 * sin(beat * 1.3 + position.x * 11. + position.z * 7.);`)
  }
  return m
}
