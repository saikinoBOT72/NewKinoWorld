// 看板にかいた絵を、板の上に重ねて描く。升の角は、なめらかにする。
import { DataTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace, type Vector3 } from 'three'
import { COLORS, at } from '#shared/ink.ts'
import { gridOf, isStation, kindOf } from '#shared/station.ts'
import type { Store } from '#shared/store.ts'

const FINE = 4, FAR = 60, LIFT = .004      // 1升の画素、見せる距離 (m)、板から浮かせる幅 (m)

// 絵を、1升 k 画素に広げる。まわりの3×3升とぼかして混ぜてから、縁を立てる
export function bake(ink: Uint8Array, k: number, [wide, high]: [number, number]) {
  const w = wide * k, h = high * k, out = new Uint8ClampedArray(w * h * 4), row = wide + 2, cells = new Uint8Array(row * (high + 2)), sum = [0, 0, 0, 0]
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) cells[(y + 1) * row + x + 1] = at(ink, x, y, wide, high)
  const parts = Array.from({ length: k }, (_, n) => { const t = (n + .5) / k; return [(1 - t) ** 2 / 2, .75 - (t - .5) ** 2, t * t / 2] })      // 升の中の場所ごとの、前、自分、次の重み
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = parts[x % k]!, py = parts[y % k]!, from = Math.floor(y / k) * row + Math.floor(x / k)
    sum[0] = sum[1] = sum[2] = sum[3] = 0
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) sum[cells[from + j * row + i]!]! += px[i]! * py[j]!
    const best = sum[1]! >= sum[2]! && sum[1]! >= sum[3]! ? 0 : sum[2]! >= sum[3]! ? 1 : 2, t = Math.max(0, Math.min(1, (.65 - sum[0]!) / .2)), n = (y * w + x) * 4, rgb = COLORS[best]!
    out[n] = rgb[0]; out[n + 1] = rgb[1]; out[n + 2] = rgb[2]; out[n + 3] = t * 255
  }
  return out
}

interface One { ink: Uint8Array; face: Mesh<PlaneGeometry, MeshLambertMaterial> }

export class Signs {
  group = new Group()
  #all = new Map<number, One>()
  #seen: unknown[] = []

  // built と inks は、変わるたびに別の物になる
  sync(all: Store[], built: object, inks: Map<number, Uint8Array>) {
    if (this.#seen[0] === built && this.#seen[1] === inks) return
    this.#seen = [built, inks]
    const left = new Set(this.#all.keys())
    for (const s of all) {
      const ink = inks.get(s.id), sign = isStation(s) && kindOf(s).sign
      if (!ink || !sign) continue
      left.delete(s.id)
      const [x, y, z, wide, tilt] = sign.face as [number, number, number, number, number]
      let one = this.#all.get(s.id)
      if (one?.ink !== ink) {
        const grid = gridOf(s)
        this.#drop(s.id)
        this.#all.set(s.id, one = { ink, face: new Mesh(new PlaneGeometry(wide, wide * grid[1] / grid[0]), paper(ink, grid)) })
        one.face.receiveShadow = true
        this.group.add(one.face)
      }
      const turn = s.turn * Math.PI / 2, c = Math.cos(turn), n = Math.sin(turn), front = z + LIFT
      one!.face.position.set(s.x + x * c + front * n, s.y + y, s.z - x * n + front * c)
      one!.face.rotation.set(0, turn, tilt, 'YXZ')
    }
    for (const id of left) this.#drop(id)
  }
  update(eye: Vector3) { for (const { face } of this.#all.values()) face.visible = face.position.distanceTo(eye) < FAR }

  #drop(id: number) {
    const one = this.#all.get(id)
    if (!one) return
    one.face.removeFromParent()
    one.face.geometry.dispose()
    one.face.material.map!.dispose()
    one.face.material.dispose()
    this.#all.delete(id)
  }
}

function paper(ink: Uint8Array, grid: [number, number]) {
  const map = new DataTexture(flip(bake(ink, FINE, grid), grid), grid[0] * FINE, grid[1] * FINE)
  Object.assign(map, { colorSpace: SRGBColorSpace, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true })
  return new MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
}
// 画像は上から、板に貼る絵は下から並ぶ
function flip(data: Uint8ClampedArray, [wide, high]: [number, number]) {
  const row = wide * FINE * 4, out = new Uint8Array(data.length)
  for (let n = 0; n < high * FINE; n++) out.set(data.subarray(n * row, (n + 1) * row), (high * FINE - 1 - n) * row)
  return out
}
