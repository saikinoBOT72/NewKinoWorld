// 施設をつなぐ電線。ゆるくたるみ、地面にはもぐらない。つなぐ途中は、白い線で見せる (つなげなければ赤)。
import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { Point } from '#shared/boxes.ts'
import type { Land } from '#shared/land.ts'
import { isPlug, plugOf, type Wire } from '#shared/wire.ts'
import type { Store } from '#shared/store.ts'

const PARTS = 10, SIDES = 4, THICK = .014, SAG = .07, DEEP = .6, RISE = .03      // 1本の区切りと角の数、太さの半分、1mごとのたるみとその上限、地面からの高さ (m)
const WHITE = 0xffffff, RED = 0xff4a36
export interface Hint { from: Point; to: Point; ok: boolean }      // つなぐ途中の線

export class Cables {
  group = new Group()
  #mesh = new Mesh(new BufferGeometry(), new MeshLambertMaterial({ color: 0x2e2930 }))
  #hint = new Line(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array((PARTS + 1) * 3), 3)), new LineBasicMaterial())
  #height: Land['height']
  #built: object | null = null
  #wires: Wire[] | null = null

  constructor({ height }: Pick<Land, 'height'>) {
    this.#height = height
    this.#mesh.receiveShadow = true
    this.#mesh.visible = this.#hint.visible = false
    this.#hint.frustumCulled = false
    this.group.add(this.#mesh, this.#hint)
  }

  sync(all: Store[], built: object, wires: Wire[]) {
    if (built === this.#built && wires === this.#wires) return
    this.#built = built
    this.#wires = wires
    const plugs = new Map(all.filter(isPlug).map(s => [s.id, plugOf(s)])), pos: number[] = [], normal: number[] = [], index: number[] = []
    for (const [a, b] of wires) { const from = plugs.get(a), to = plugs.get(b); if (from && to) tube(this.#rope(from, to), pos, normal, index) }
    this.#mesh.geometry.dispose()
    this.#mesh.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3)).setIndex(index)
    this.#mesh.visible = pos.length > 0
  }
  hint(h: Hint | null) {
    this.#hint.visible = !!h
    if (!h) return
    const p = this.#hint.geometry.attributes.position!
    this.#rope(h.from, h.to).forEach((v, n) => p.setXYZ(n, v.x, v.y, v.z))
    p.needsUpdate = true
    ;(this.#hint.material as LineBasicMaterial).color.set(h.ok ? WHITE : RED)
  }

  #rope(from: Point, to: Point) {
    const a = new Vector3(from.x, from.y, from.z), b = new Vector3(to.x, to.y, to.z), sag = Math.min(DEEP, a.distanceTo(b) * SAG)
    return Array.from({ length: PARTS + 1 }, (_, n) => {
      const t = n / PARTS, p = a.clone().lerp(b, t)
      p.y -= sag * 4 * t * (1 - t)
      if (n && n < PARTS) p.y = Math.max(p.y, this.#height(p.x, p.z) + RISE)
      return p
    })
  }
}

// 点を結ぶ、四角い管
function tube(line: Vector3[], pos: number[], normal: number[], index: number[]) {
  const side = new Vector3(), up = new Vector3(), out = new Vector3(), way = new Vector3()
  line.forEach((p, n) => {
    way.subVectors(line[Math.min(n + 1, line.length - 1)]!, line[Math.max(0, n - 1)]!).normalize()
    side.crossVectors(way, Math.abs(way.y) > .95 ? X : Y).normalize()
    up.crossVectors(side, way)
    const from = pos.length / 3
    for (let k = 0; k < SIDES; k++) {
      const a = k / SIDES * Math.PI * 2
      out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      pos.push(p.x + out.x * THICK, p.y + out.y * THICK, p.z + out.z * THICK)
      normal.push(out.x, out.y, out.z)
      if (n) { const l = (k + 1) % SIDES, was = from - SIDES; index.push(was + k, was + l, from + k, was + l, from + l, from + k) }
    }
  })
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
