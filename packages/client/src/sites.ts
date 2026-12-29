// 人が置いた施設を描く。近いと細かい形、遠いと軽い形。火は、付いている間だけ見える。
import { AdditiveBlending, type BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector3, type Material, type MeshLambertMaterial } from 'three'
import info from '#assets/models.json' with { type: 'json' }
import { KINDS, isStation, type Station } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'
import type { Model } from './models.ts'
import { merge } from './shapes.ts'

const CLOSE = 12, TINY = .0016, GLOW = 1.5, OUT = .3      // 細かい形で見せる距離 (m)、描かない小ささ (1m先での m)、火の明かりの大きさと、前へ出す幅 (m)
interface Shape { lods: BufferGeometry[]; cold: BufferGeometry[]; fire: BufferGeometry[]; at: Vector3 }      // cold = 火が消えた形、fire = 別になっている炎
interface One { station: Station; body: Mesh; flame: Mesh | null; glow: Sprite; radius: number }

export class Sites {
  group = new Group()
  #shapes: Shape[]
  #all: One[] = []
  #material: Material
  #black = new MeshBasicMaterial({ side: DoubleSide })
  #light = new SpriteMaterial({ map: halo(), blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })
  #built: object | null = null

  // modelOf = モデルの名前から。material = 汚れを付けた材質、colors = 色見本のある材質
  constructor(modelOf: (id: string) => Model, material: Material, colors: MeshLambertMaterial) {
    this.#material = material
    const glows = glowOf(colors)
    this.#shapes = KINDS.map(({ id, melt }) => {
      const { near, far } = modelOf(id), { sockets } = info.models[id as 'prop_furnace'] as { sockets: Record<string, number[]> }
      const some = (fire: boolean) => [near, far].flatMap((g, lod) => { const one = pick(g, fire); return one.children.length ? merge(one, lod) : [] })
      const lods = some(false)
      return { lods, cold: melt === undefined ? lods : lods.map(g => chill(g, glows)), fire: some(true), at: new Vector3(...sockets.Socket_Fire ?? sockets.Socket_LanternLight ?? [0, 0, 0]) }
    })
  }

  get shapes() { return this.#shapes.map(s => s.cold[0]!) }      // 種類ごとの、細かい形
  // 変わっていれば作り直して true
  sync(all: Store[], built: object): boolean {
    if (built === this.#built) return false
    this.#built = built
    this.group.clear()
    this.#all = all.filter(isStation).map(station => {
      const { lods, cold, fire, at } = this.#shapes[station.kind]!, root = new Group(), body = new Mesh((station.lit ? lods : cold)[0], this.#material), dark = new Mesh(lods[1], this.#black), glow = new Sprite(this.#light)
      const flame = fire[0] ? new Mesh(fire[0], this.#material) : null
      body.receiveShadow = true
      dark.castShadow = true
      dark.layers.set(1)      // 影だけの形 (sun.ts)
      glow.position.copy(at).setZ(at.z + OUT)
      if (flame) root.add(flame)
      root.add(body, dark, glow)
      root.position.set(station.x, station.y, station.z)
      root.rotation.y = station.turn * Math.PI / 2
      this.group.add(root)
      body.geometry.computeBoundingSphere()
      return { station, body, flame, glow, radius: body.geometry.boundingSphere!.radius }
    })
    return true
  }

  update(eye: Vector3, now: number) {
    for (const { station: s, body, flame, glow, radius } of this.#all) {
      const far = Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z), { lods, cold, fire } = this.#shapes[s.kind]!, lod = far < CLOSE ? 0 : 1
      const beat = 1 + Math.sin(now * .011 + s.id) * .06 + Math.sin(now * .027 + s.id * 2) * .05
      body.visible = radius > TINY * far
      body.geometry = (s.lit ? lods : cold)[lod]!
      glow.visible = s.lit && body.visible
      glow.scale.setScalar(GLOW * beat)
      if (!flame) continue
      flame.visible = glow.visible
      flame.geometry = fire[lod]!
      flame.scale.set(2 - beat, beat, 2 - beat)
    }
  }
}

// 炎の部品だけか、炎のほか全部
function pick(from: Group, fire: boolean) {
  const g = new Group()
  for (const o of from.children) if (/^Fire(_|$)/.test(o.name) === fire) g.add(o.clone())
  g.updateMatrixWorld(true)
  return g
}

// 色見本の、その場所が光るか。下半分が光る色 (models.ts の GLOW)
function glowOf({ map }: MeshLambertMaterial) {
  const image = map!.image as HTMLImageElement, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, { width: w, height: h } = image
  c.width = w
  c.height = h
  g.drawImage(image, 0, 0)
  const { data } = g.getImageData(0, 0, w, h)
  const sum = (u: number, v: number) => { const k = (Math.floor(v * h) * w + Math.floor(u * w)) * 4; return data[k]! + data[k + 1]! + data[k + 2]! }
  return { glows: (u: number, v: number) => sum(u, v + .5) > 40, light: sum }
}
// 光る面を、同じモデルのいちばん暗い色に替える
function chill(from: BufferGeometry, { glows, light }: ReturnType<typeof glowOf>) {
  const g = from.clone(), uv = g.attributes.uv!
  let dark = [0, 0], least = Infinity
  for (let n = 0; n < uv.count; n++) { const u = uv.getX(n), v = uv.getY(n), l = light(u, v); if (l < least && !glows(u, v)) { least = l; dark = [u, v] } }
  for (let n = 0; n < uv.count; n++) if (glows(uv.getX(n), uv.getY(n))) uv.setXY(n, dark[0]!, dark[1]!)
  return g
}
function halo() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, S = 64, f = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  c.width = c.height = S
  for (const [at, color] of [[0, '#ffb45a70'], [.35, '#ff8a3038'], [1, '#ff7a2000']] as const) f.addColorStop(at, color)
  g.fillStyle = f
  g.fillRect(0, 0, S, S)
  return new CanvasTexture(c)
}
