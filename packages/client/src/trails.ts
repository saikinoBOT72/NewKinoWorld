// 飛んでいく銃の弾の光。白い半透明の短い線で、古い所からすぐ消える。霧の向こうでは見えない。
import { DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, type Vector3 } from 'three'
import { MIST } from './day.ts'

const FADE = .09, MOST = 1024      // 1点が消えるまでの秒、線の切れ端の数

// 通った点と、その時からの秒
interface Point { x: number; y: number; z: number; age: number }
export type Trail = Point[]

export class Trails {
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>
  #all: Trail[] = []
  #ends = ['a', 'b'].map(() => new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage))

  constructor() {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
    g.setIndex([0, 2, 1, 1, 2, 3])
    g.setAttribute('a', this.#ends[0]!)
    g.setAttribute('b', this.#ends[1]!)
    g.instanceCount = 0
    // 太さは近くで2cm、遠くても細くなりすぎない。目の後ろに出た分は切る
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, uniforms: { size: { value: new Vector2() }, thin: MIST },
      vertexShader: `attribute vec4 a, b; uniform vec2 size; uniform float thin; varying float left;
        void main() {
          vec3 p = (viewMatrix * vec4(a.xyz, 1.)).xyz, q = (viewMatrix * vec4(b.xyz, 1.)).xyz;
          float near = -.15, u = a.w, v = b.w;
          if (p.z > near && q.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
          if (p.z > near) { float t = (near - p.z) / (q.z - p.z); p = mix(p, q, t); u = mix(u, v, t); }
          else if (q.z > near) { float t = (near - q.z) / (p.z - q.z); q = mix(q, p, t); v = mix(v, u, t); }
          vec4 c = projectionMatrix * vec4(p, 1.), d = projectionMatrix * vec4(q, 1.), here = position.x < .5 ? c : d;
          vec2 way = (d.xy / d.w - c.xy / c.w) * size;
          float far = length(way), wide = clamp(.01 * projectionMatrix[1][1] * size.y / here.w, size.y / 280., size.y / 90.);
          way = far > .001 ? way / far : vec2(1., 0.);
          here.xy += vec2(-way.y, way.x) * position.y * wide / size * here.w;
          gl_Position = here;
          float mist = length(position.x < .5 ? p : q) * thin;
          left = (position.x < .5 ? u : v) * exp(-mist * mist);
        }`,
      fragmentShader: 'varying float left; void main() { if (left <= 0.) discard; gl_FragColor = vec4(1., 1., 1., pow(left, .7) * .7); }',
    })
    this.mesh = new Mesh(g, material)
    this.mesh.frustumCulled = false
    this.mesh.onBeforeRender = r => { r.getDrawingBufferSize(material.uniforms.size!.value as Vector2) }
  }

  start({ x, y, z }: Vector3): Trail {
    const trail = [{ x, y, z, age: 0 }]
    this.#all.push(trail)
    return trail
  }

  // 前の跡を古くしてから、今の点を足す。advance → 弾ごとに reach → draw の順に呼ぶ
  advance(dt: number) {
    for (const t of this.#all) {
      for (const p of t) p.age += dt
      while (t[1] && t[1].age >= FADE) t.shift()
    }
    this.#all = this.#all.filter(t => t.at(-1)!.age < FADE)
  }
  reach(trail: Trail, { x, y, z }: { x: number; y: number; z: number }) { trail.push({ x, y, z, age: 0 }) }
  draw() {
    let n = 0
    const [a, b] = this.#ends as [InstancedBufferAttribute, InstancedBufferAttribute]
    for (const t of this.#all) for (let k = 1; k < t.length && n < MOST; k++, n++) {
      const p = t[k - 1]!, q = t[k]!
      a.setXYZW(n, p.x, p.y, p.z, 1 - p.age / FADE)
      b.setXYZW(n, q.x, q.y, q.z, 1 - q.age / FADE)
    }
    a.needsUpdate = b.needsUpdate = true
    this.mesh.geometry.instanceCount = n
  }
}
