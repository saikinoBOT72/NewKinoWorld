// 足もとの飾り: 草むら、花、落ち葉、とげのやぶ、小石、打ち上がったがらくた、めくれた舗装 (content/island.json の adorn)。通り抜け、採れない。場所から決まるので、いつ見ても、どの画質でも同じ。
import { Box3, type BufferGeometry, DynamicDrawUsage, DoubleSide, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Sphere, Vector3, type Material, type PerspectiveCamera } from 'three'
import island from '#content/island.json' with { type: 'json' }
import type { Land } from '#shared/land.ts'
import type { Place } from '#shared/move.ts'
import type { Thing } from '#shared/settle.ts'
import { dice } from '#shared/shot.ts'
import { clock } from './air.ts'
import type { Shape } from './shapes.ts'
import { edgeAt, lushAt, soilAt } from './soil.ts'

interface Bunch { name: string; models: Record<string, number>; by?: string; chance: number; on: number[]; above: number; count: number[]; wide: number; size: number[]; old?: boolean; lie?: boolean }
export interface Bit { model: string; x: number; y: number; z: number; turn: number; size: number; lie: boolean }

const CELL = 8, REACH = 48, SEEN = 100, FADE = .7      // 升目と届く距離 (m)、半径の何倍まで見えるか、縮み始める所
const NEAR: Record<string, number> = { tree: 6, rock: 5 }, LUSH = .5, EDGE = [3.2, 6] as const, ROAD = 2.8      // 木と岩のそばとみなす遠さ (m)、草の多い所、道ばた (道の真ん中からの m)、道に出さない幅
const BODY = .3, TALL = 1.6, ROOM = 300, HEAVY = 500, STEP = .4      // 物と重ねない半径と高さ (m)、1つの形の上限、遠くの形も使う三角形の数、傾きを調べる幅
const RINGS = Math.ceil(REACH / CELL), BUNCHES = island.adorn.groups as unknown as Bunch[], SPOTS = island.adorn.spots as [string, number, number, number][]
const OLD = new Set([...BUNCHES.filter(b => b.old).flatMap(b => Object.keys(b.models)), ...SPOTS.map(([model]) => model)])
const SORT = [['tree', /^nature_(conifer|stump|fallen|bare|dead)/], ['rock', /^nature_boulder/]] as const

// 飾りの場所を決める。返す関数は、升目 (i, j) から始まる集まりの全部
export function planter(land: Land, { boxes }: Pick<Place, 'boxes'>, things: Thing[]) {
  const by = new Map<string, Thing[]>(), key = (what: string, i: number, j: number) => `${what} ${i} ${j}`
  for (const [what, name] of SORT) for (const t of things) if (name.test(t.model)) { const k = key(what, Math.floor(t.x / CELL), Math.floor(t.z / CELL)), list = by.get(k); if (list) list.push(t); else by.set(k, [t]) }
  const beside = (what: string, x: number, z: number) => [-1, 0, 1].some(a => [-1, 0, 1].some(b => by.get(key(what, Math.floor(x / CELL) + a, Math.floor(z / CELL) + b))?.some(t => Math.hypot(t.x - x, t.z - z) < NEAR[what]!)))

  return (i: number, j: number): Bit[] => {
    const bits: Bit[] = []
    if (Math.max(Math.abs(i), Math.abs(j)) * CELL > land.half - CELL * 2) return bits
    BUNCHES.forEach((b, n) => {
      const random = dice(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(n + 1, 83492791)), x0 = (i + random()) * CELL, z0 = (j + random()) * CELL
      if (random() > b.chance || edgeAt(land, x0, z0) > .5) return
      const { road } = soilAt(land, x0, z0)
      if (b.by === 'lush' ? lushAt(x0, z0) < LUSH : b.by === 'road' ? road < EDGE[0] || road > EDGE[1] : b.by && !beside(b.by, x0, z0)) return
      const models = Object.entries(b.models), all = models.reduce((sum, [, w]) => sum + w, 0), count = b.count[0]! + Math.floor(random() * (b.count[1]! - b.count[0]! + 1))
      for (let k = 0; k < count; k++) {
        const way = random() * Math.PI * 2, far = Math.sqrt(random()) * b.wide * (count > 1 ? 1 : 0), x = x0 + Math.cos(way) * far, z = z0 + Math.sin(way) * far
        let pick = random() * all
        const model = models.find(([, w]) => (pick -= w) < 0)![0], size = b.size[0]! + random() * (b.size[1]! - b.size[0]!), turn = random() * Math.PI * 2
        const y = land.height(x, z), soil = soilAt(land, x, z)
        if (y < b.above || !b.on.includes(soil.kind) || soil.road < ROAD || boxes.near(x, z, BODY * size, y - .1, y + TALL).length) continue
        bits.push({ model, x, y, z, turn, size, lie: !!b.lie })
      }
    })
    for (const [model, x, z, turn] of SPOTS) if (Math.floor(x / CELL) === i && Math.floor(z / CELL) === j) { const y = land.height(x, z); if (!boxes.near(x, z, BODY, y - .1, y + TALL).length) bits.push({ model, x, y, z, turn: turn * Math.PI / 180, size: 1, lie: true }) }
    return bits
  }
}

interface One { ball: Sphere; matrix: Matrix4; size: number; reach: number; kind: Kind }
interface Kind { round: Sphere; error: number[]; lods: InstancedMesh[]; dark: InstancedMesh | null }

export class Adorn {
  group = new Group()
  #plant: ReturnType<typeof planter>
  #land: Land
  #kinds = new Map<string, Kind>()
  #all: One[] = []
  #here = ''
  #had: unknown[] = []
  #view = new Frustum()

  constructor(land: Land, place: Place & { things: Thing[] }, shapes: Record<string, Shape>, fresh: Material, old: Material) {
    this.#land = land
    this.#plant = planter(land, place, place.things)
    const soft = sway(fresh), black = new MeshBasicMaterial({ side: DoubleSide })
    const mesh = (g: BufferGeometry, m: Material) => { const o = new InstancedMesh(g, m, ROOM); o.instanceMatrix.setUsage(DynamicDrawUsage); o.frustumCulled = o.matrixAutoUpdate = o.visible = false; o.count = 0; this.group.add(o); return o }
    for (const model of new Set([...BUNCHES.flatMap(b => Object.keys(b.models)), ...SPOTS.map(([model]) => model)])) {
      const { lods, error } = shapes[model]!, worn = OLD.has(model)
      // 描く回数を減らすため、いちばん細かい形は使わず、小さい物は遠くも同じ形にする
      const used = lods.slice(1, lods[1]!.index!.count / 3 > HEAVY ? undefined : 2), near = used.map(g => { const m = mesh(g, worn ? old : soft); m.receiveShadow = true; return m }), dark = worn ? mesh(lods.at(-1)!, black) : null
      if (dark) { dark.castShadow = true; dark.layers.set(1) }
      this.#kinds.set(model, { round: new Box3().setFromBufferAttribute(lods[0]!.getAttribute('position') as never).getBoundingSphere(new Sphere()), error: error.slice(1, used.length), lods: near, dark })
    }
  }

  // 建てた物か施設が替わったら、重なる飾りを選び直す
  sync(...now: unknown[]) { if (now.some((v, n) => v !== this.#had[n])) { this.#had = now; this.#here = '' } }

  #gather(i: number, j: number) {
    this.#all = []
    for (let b = -RINGS; b <= RINGS; b++) for (let a = -RINGS; a <= RINGS; a++) for (const { model, x, y, z, turn, size, lie } of this.#plant(i + a, j + b)) {
      const kind = this.#kinds.get(model)!, { height } = this.#land
      TURN.setFromAxisAngle(UP, turn)
      if (lie) TURN.premultiply(TILT.setFromUnitVectors(UP, WAY.set(height(x - STEP, z) - height(x + STEP, z), STEP * 2, height(x, z - STEP) - height(x, z + STEP)).normalize()))
      const matrix = new Matrix4().compose(AT.set(x, y, z), TURN, SIZE.setScalar(size)), ball = kind.round.clone().applyMatrix4(matrix)
      this.#all.push({ ball, matrix, size, kind, reach: Math.min(REACH, ball.radius * SEEN) })
    }
  }

  // 影を落とす物 (やぶと小石) を選び直す
  shade(_rough: number, inside: (ball: Sphere) => boolean) {
    for (const { dark } of this.#kinds.values()) if (dark) dark.count = 0
    for (const { kind: { dark }, ball, matrix } of this.#all) if (dark && dark.count < ROOM && inside(ball)) dark.setMatrixAt(dark.count++, matrix)
    for (const { dark } of this.#kinds.values()) if (dark) { dark.visible = dark.count > 0; dark.instanceMatrix.needsUpdate = true }
  }

  // sloppy = 1m先で何mの形のずれまで許すか
  update(camera: PerspectiveCamera, sloppy: number) {
    const { x, y, z } = camera.position, i = Math.floor(x / CELL), j = Math.floor(z / CELL), here = `${i} ${j}`
    if (here !== this.#here) { this.#here = here; this.#gather(i, j) }
    camera.updateMatrixWorld()
    this.#view.setFromProjectionMatrix(SCREEN.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    for (const { lods } of this.#kinds.values()) for (const m of lods) m.count = 0
    for (const { ball, matrix, size, reach, kind: { error, lods } } of this.#all) {
      const far = Math.hypot(ball.center.x - x, ball.center.y - y, ball.center.z - z)
      if (far > reach || !this.#view.intersectsSphere(ball)) continue
      let n = 0
      while (n < error.length && error[n]! * size <= sloppy * far) n++
      const m = lods[n]!, left = Math.min(1, (1 - far / reach) / (1 - FADE))
      if (m.count >= ROOM) continue
      // 届く所の端では、縮んで消える
      const to = m.instanceMatrix.array, at = m.count++ * 16
      matrix.toArray(to, at)
      if (left < 1) for (let k = 0; k < 11; k++) to[at + k]! *= left
    }
    for (const { lods } of this.#kinds.values()) for (const m of lods) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
    }
  }
}

// 草 (cover.ts) と同じ風で、先ほど大きくゆれる
function sway(from: Material) {
  const m = from.clone()
  m.onBeforeCompile = s => {
    s.uniforms.clock = clock
    s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.xz += sin(clock * 1.7 + instanceMatrix[3].x * .7 + instanceMatrix[3].z) * .05 * max(0., position.y);`)
  }
  m.customProgramCacheKey = () => 'sway'
  return m
}
const UP = new Vector3(0, 1, 0), AT = new Vector3(), SIZE = new Vector3(), WAY = new Vector3(), TURN = new Quaternion(), TILT = new Quaternion(), SCREEN = new Matrix4()
