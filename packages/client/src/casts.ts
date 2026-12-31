// 釣りの糸と浮き。さおの先から飛び、波にゆれ、魚がかかると沈んで輪が広がる。遠くても見えるよう、離れるほど大きく描く。
import { BufferAttribute, BufferGeometry, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, RingGeometry, Vector3, type Material } from 'three'
import type { Cast } from '#shared/fish.ts'
import type { Model } from './models.ts'
import { merge } from './shapes.ts'

const FLY = 420, ARC = 1.6, SAG = .5, POINTS = 12      // 飛ぶ時間 (ミリ秒)、弧の高さ、糸のたるみ (m)、糸の点の数
const GROW = .45, LEAST = 2, BIGGEST = 7, FLOAT = .012, WAVE = .02, PLUNGE = .2      // 1m離れるごとに大きくする分と、その幅、水から出す高さ (大きさ1で)、波のゆれ、沈む深さ (m)
const RIPPLE = 900, AGAIN = 450, WIDE = .9      // 輪が消えるまでと、次の輪までの時間 (ミリ秒)、輪の半径 (m)

// 釣りざおの浮きを、真ん中が原点の形で取り出す
export function floatOf({ parts }: Model) {
  const float = parts.Float!.clone(), all = new Group()
  float.position.set(0, 0, 0)
  all.add(float).updateMatrixWorld(true)
  return merge(all, 0)
}

interface One { root: Group; float: Mesh; line: Line; rings: Mesh<RingGeometry, MeshBasicMaterial>[]; born: number; bit: number }

export class Casts {
  group = new Group()
  #all = new Map<number, One>()
  #float: BufferGeometry
  #material: Material
  #thread = new LineBasicMaterial({ color: 0xd6cbab, transparent: true, opacity: .85 })
  #ring = new RingGeometry(.9, 1, 28).rotateX(-Math.PI / 2)

  constructor(float: BufferGeometry, material: Material) { this.#float = float; this.#material = material }

  // tip = その人のさおの先。見えなければ null
  update(casts: Cast[], tip: (id: number) => Vector3 | null, eye: Vector3, now: number) {
    for (const [id, { root, line, rings }] of this.#all) if (!casts.some(c => c.id === id)) { this.group.remove(root); line.geometry.dispose(); for (const r of rings) r.material.dispose(); this.#all.delete(id) }
    for (const { id, x, z, bite } of casts) {
      const o = this.#all.get(id) ?? this.#add(id, now), { float, line, rings } = o, from = tip(id), t = Math.min(1, (now - o.born) / FLY)
      if (bite) o.bit ||= now; else o.bit = 0
      const y = bite ? -PLUNGE * (.6 + .4 * Math.sin(now * .022)) : Math.sin(now * .0021 + id) * WAVE
      END.set(x, y, z)
      if (from && t < 1) { END.lerpVectors(from, END, t); END.y += Math.sin(Math.PI * t) * ARC }
      float.rotation.set(Math.sin(now * .0017) * .12, 0, Math.cos(now * .0013) * .12)
      const big = Math.max(LEAST, Math.min(BIGGEST, 1 + eye.distanceTo(END) * GROW))
      END.y += FLOAT * big
      float.position.copy(END)
      float.scale.setScalar(big)
      line.visible = !!from
      if (from) this.#draw(line, from, END)
      const since = o.bit ? now - o.bit : now - o.born - FLY      // 落ちたときに1つ、かかっている間は続けて
      rings.forEach((r, n) => {
        const age = since - n * AGAIN, k = (o.bit && age > 0 ? age % RIPPLE : age) / RIPPLE
        r.visible = k > 0 && k < 1 && (!!o.bit || !n)
        r.position.set(x, .03, z)
        r.scale.setScalar(.12 + WIDE * k)
        r.material.opacity = (1 - k) * .9
      })
    }
  }

  #add(id: number, now: number): One {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(POINTS * 3), 3))
    const o = { root: new Group(), float: new Mesh(this.#float, this.#material), line: new Line(geometry, this.#thread), rings: [0, 1].map(() => new Mesh(this.#ring, new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }))), born: now, bit: 0 }
    o.line.frustumCulled = false
    for (const m of [o.line, ...o.rings]) m.renderOrder = 1      // 海の上に描く
    o.root.add(o.float, o.line, ...o.rings)
    this.group.add(o.root)
    this.#all.set(id, o)
    return o
  }

  #draw(line: Line, from: Vector3, to: Vector3) {
    const p = line.geometry.attributes.position!
    for (let n = 0; n < POINTS; n++) {
      const k = n / (POINTS - 1), at = AT.lerpVectors(from, to, k)
      p.setXYZ(n, at.x, Math.max(Math.min(at.y, to.y), at.y - Math.sin(Math.PI * k) * SAG), at.z)
    }
    p.needsUpdate = true
  }
}
const END = new Vector3(), AT = new Vector3()
