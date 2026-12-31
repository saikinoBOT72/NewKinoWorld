// 降る物。目のまわりの雨の筋、地面と屋根と海のしぶき、横に流れる砂の粒。屋根の下には入らない。粒の動きは絵の計算でするので、毎回作るのは、上から見た高さの表だけ。
import { BufferGeometry, DataTexture, Float32BufferAttribute, FloatType, Group, Mesh, ShaderMaterial, Vector3 } from 'three'
import type { Place } from '#shared/move.ts'
import { waterAt } from '#shared/water.ts'
import { FALL, GLIM } from './day.ts'

const N = 40, CELL = .5, WIDE = N * CELL, TALL = 14, LOW = 5      // 高さの表の升目の数と広さ、降る所の幅、高さ、目より下の分 (m)
const EACH = 40      // 1コマで調べ直す升目の数 (建てたり壊したりに追いつく)
// 数、動き (m/秒)、筋の幅と長さ (m)、色、濃さ
const KINDS = {
  rain: { count: 2200, wind: [1.2, -11, .7], size: [.0045, .42], color: [.80, .86, .92], thick: .42 },
  dust: { count: 1100, wind: [8.5, -.35, 3.2], size: [.006, .16], color: [.98, .80, .56], thick: .55 },
}
const SPLASH = 700, BLINK = 3.2      // しぶきの数、1秒に出る回数

const COVER = `uniform sampler2D cover; uniform vec3 eye; uniform float much;
vec4 coverAt(vec2 cell) { return texelFetch(cover, ivec2(mod(cell, ${N}.)), 0); }`
const OUT = 'gl_Position = vec4(2., 2., 2., 1.);'      // 画面の外へやって、描かない
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>'

export class Fall {
  group = new Group()
  #place: Place
  #tops = new Float32Array(N * N * 4)      // 升目ごとの、雨が当たる高さと、測った場所 (x z)
  #cells = new Int32Array(N * N * 2).fill(1 << 30)      // 今、どこの升目か
  #cover = new DataTexture(this.#tops, N, N, undefined, FloatType)
  #next = 0
  #eye = { value: new Vector3() }
  #streaks: { kind: 'rain' | 'dust'; mesh: Mesh; way: Vector3; much: { value: number } }[]
  #splash: Mesh
  #time = { value: 0 }

  constructor(place: Place) {
    this.#place = place
    const cover = { value: this.#cover }, common = { cover, eye: this.#eye, glim: GLIM }
    this.#streaks = (['rain', 'dust'] as const).map(kind => {
      const { count, wind, size, color, thick } = KINDS[kind], much = { value: 0 }, way = new Vector3()
      const mesh = quads(count, new ShaderMaterial({
        transparent: true, depthWrite: false, side: 2, uniforms: { ...common, much, way: { value: way }, dir: { value: new Vector3(...wind).normalize() } },
        vertexShader: `attribute vec4 seed; uniform vec3 way, dir; varying float left; ${COVER}
          void main() {
            const vec3 box = vec3(${WIDE.toFixed(1)}, ${TALL.toFixed(1)}, ${WIDE.toFixed(1)});
            vec3 from = eye - vec3(box.x / 2., ${LOW.toFixed(1)}, box.z / 2.), p = from + mod(seed.xyz * box + way - from, box), off = p - eye;
            float far = length(off.xz);
            left = smoothstep(${(WIDE / 2).toFixed(1)}, ${(WIDE / 2 - 3).toFixed(1)}, far) * smoothstep(.5, 1.4, length(off)) * ${thick};
            if (seed.w >= much || left <= 0. || p.y < coverAt(floor(p.xz / ${CELL})).r) { ${OUT} return; }
            vec3 side = normalize(cross(dir, off));
            p += side * position.x * ${size[0]} * (1. + far * .22) - dir * position.y * ${size[1]};      // 遠くても細くなりすぎない
            left *= 1. - .6 * position.y;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `uniform vec3 glim; varying float left; void main() { gl_FragColor = vec4(glim * vec3(${color}), left); ${END}\n}`,
      }))
      return { kind, mesh, way, much }
    })
    this.#splash = quads(SPLASH, new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, uniforms: { ...common, much: this.#streaks[0]!.much, time: this.#time },
      vertexShader: `attribute vec4 seed; uniform float time; varying vec2 at; varying float left; ${COVER}
        void main() {
          float beat = time * ${BLINK} + seed.z, turn = floor(beat), age = beat - turn;
          vec2 luck = fract(seed.xy + turn * vec2(.618, .755)), cell = floor(eye.xz / ${CELL}) + floor((luck - .5) * ${N}.);
          vec4 top = coverAt(cell);
          vec3 p = vec3(top.g, top.r + .025, top.b);
          at = vec2(position.x, position.y * 2. - 1.);
          left = (1. - age) * smoothstep(${(WIDE / 2).toFixed(1)}, ${(WIDE / 2 - 3).toFixed(1)}, distance(p.xz, eye.xz));
          if (seed.w >= much || left <= 0.) { ${OUT} return; }
          p.xz += at * (.02 + .06 * age);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `uniform vec3 glim; varying vec2 at; varying float left; void main() {
        float r = length(at), ring = smoothstep(.5, .8, r) * smoothstep(1., .85, r);
        if (ring <= 0.) discard;
        gl_FragColor = vec4(glim * vec3(.80, .86, .92), ring * left * .55); ${END}
      }`,
    }))
    this.group.add(...this.#streaks.map(s => s.mesh), this.#splash)
  }

  update(eye: Vector3, now: number) {
    for (const s of this.#streaks) {
      s.mesh.visible = (s.much.value = FALL[s.kind]) > 0
      const { wind } = KINDS[s.kind]
      s.way.set(wind[0]! * now % WIDE, wind[1]! * now % TALL, wind[2]! * now % WIDE)      // 長く遊んでも桁が足りるように、箱の幅で戻す
    }
    this.#splash.visible = FALL.rain > 0
    if (!FALL.rain && !FALL.dust) return
    this.#eye.value.copy(eye)
    this.#time.value = now % 1000
    const i = Math.floor(eye.x / CELL) - N / 2, j = Math.floor(eye.z / CELL) - N / 2
    let changed = 0
    for (let b = j; b < j + N; b++) for (let a = i; a < i + N; a++) {
      const n = wrap(b) * N + wrap(a), again = (n - this.#next + N * N) % (N * N) < EACH
      if (!again && this.#cells[n * 2] === a && this.#cells[n * 2 + 1] === b) continue
      const x = (a + Math.random()) * CELL, z = (b + Math.random()) * CELL
      this.#cells[n * 2] = a
      this.#cells[n * 2 + 1] = b
      this.#tops.set([Math.max(waterAt(x, z), this.#place.height(x, z), this.#place.boxes.floor(x, z, .02, Infinity)), x, z], n * 4)
      changed++
    }
    this.#next = (this.#next + EACH) % (N * N)
    if (changed) this.#cover.needsUpdate = true
  }
}
const wrap = (n: number) => ((n % N) + N) % N

// 1つが四角1枚。position は角 (-1〜1、0〜1)、seed は四角ごとの乱数で、w は弱いときに減らす順
function quads(count: number, material: ShaderMaterial) {
  const corner: number[] = [], seed: number[] = [], index: number[] = []
  for (let n = 0; n < count; n++) {
    const luck = [Math.random(), Math.random(), Math.random(), n / count]
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) { corner.push(x, y, 0); seed.push(...luck) }
    index.push(...[0, 1, 2, 0, 2, 3].map(k => n * 4 + k))
  }
  const g = new BufferGeometry().setIndex(index).setAttribute('position', new Float32BufferAttribute(corner, 3)).setAttribute('seed', new Float32BufferAttribute(seed, 4)), mesh = new Mesh(g, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 2      // 空と海の後
  return mesh
}
