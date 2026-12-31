// 足もとの草と小石。目のまわりだけに置き、遠くは縮んで消える。場所から決まるので、いつ見ても、どの画質でも同じ。
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type Material } from 'three'
import type { Land } from '#shared/land.ts'
import type { Place } from '#shared/move.ts'
import { dice } from '#shared/shot.ts'
import { waterAt } from '#shared/water.ts'
import { clock } from './air.ts'
import { ROCK } from './paint.ts'
import { lushAt, soilAt } from './soil.ts'

const CELL = 8, REACH = 48, GRASS = 110, STONES = 16, FOOT = .1, TALL = 1.6      // 升目と届く距離 (m)、升目1つで試す数、物と重ねない太さと高さ (m)。高さは飾り (adorn.ts) と同じ
const TUFT = [0x8d7d4c, 0x5c7a38, 0x7d7f4a, 0x77752c, 0x8c9f4f].map(c => new Color(c)), CHIP = ROCK.map(c => new Color(c))      // 草と石の色。地域の順
const RINGS = Math.ceil(REACH / CELL), CELLS = (2 * RINGS + 1) ** 2

export class Cover {
  group = new Group()
  #land: Land
  #boxes: Place['boxes']
  #grass: InstancedMesh
  #stones: InstancedMesh
  #here = ''
  #had: unknown[] = []

  constructor(land: Land, { boxes }: Place) {
    this.#land = land
    this.#boxes = boxes
    this.#grass = new InstancedMesh(tuft(), shrink(new MeshLambertMaterial({ vertexColors: true }), 'transformed.xz += sin(clock * 1.7 + spot.x * .7 + spot.y) * .09 * position.y;'), CELLS * GRASS)
    this.#stones = new InstancedMesh(new IcosahedronGeometry(1, 0), shrink(new MeshLambertMaterial({ flatShading: true }), ''), CELLS * STONES)
    for (const m of [this.#grass, this.#stones]) { m.frustumCulled = false; m.receiveShadow = true; m.setColorAt(0, TINT); this.group.add(m) }
  }

  // 建てた物か施設が替わったら、置き直す
  sync(...now: unknown[]) { if (now.some((v, n) => v !== this.#had[n])) { this.#had = now; this.#here = '' } }

  update(eye: Vector3) {
    const i = Math.floor(eye.x / CELL), j = Math.floor(eye.z / CELL), here = `${i} ${j}`
    if (here === this.#here) return
    this.#here = here
    this.#grass.count = this.#stones.count = 0
    for (let b = -RINGS; b <= RINGS; b++) for (let a = -RINGS; a <= RINGS; a++) this.#fill(i + a, j + b)
    for (const m of [this.#grass, this.#stones]) { m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true; m.visible = m.count > 0 }
  }

  #fill(i: number, j: number) {
    const random = dice(Math.imul(i, 73856093) ^ Math.imul(j, 19349663)), land = this.#land
    if (Math.max(Math.abs(i), Math.abs(j)) * CELL > land.half - CELL) return
    for (let n = 0; n < GRASS + STONES; n++) {
      const x = (i + random()) * CELL, z = (j + random()) * CELL, luck = random(), size = random(), turn = random() * Math.PI * 2, tone = .8 + random() * .4
      const { kind, road } = soilAt(land, x, z), y = land.height(x, z), edge = road > 2.5 && road < 4.3, grass = n < GRASS
      if (grass) {
        const lush = lushAt(x, z)
        if (kind || road < 2.5 || y < 1 || y < waterAt(x, z) + .1 || luck > (edge ? .5 : lush > .52 ? .8 : lush > .43 ? .16 : .03)) continue
      } else if (y < -.6 || luck > (edge ? .9 : road < 2.5 ? .06 : kind === 2 ? .5 : kind ? .14 : .2)) continue
      if (this.#boxes.near(x, z, FOOT, y - .1, y + TALL).length) continue      // 店や、建てた家の下
      const m = grass ? this.#grass : this.#stones, s = grass ? .17 + .24 * size * size + (edge ? 0 : .05) : .035 + .13 * size ** 3
      if (grass) SIZE.set(s * 1.1, s, s * 1.1); else SIZE.set(s * (1 + luck), s * .7, s)
      m.setMatrixAt(m.count, M.compose(AT.set(x, y - (grass ? .02 : s * .2), z), TURN.setFromAxisAngle(UP, turn), SIZE))
      m.setColorAt(m.count++, this.#tint(grass ? TUFT : CHIP, x, z).multiplyScalar(grass ? tone : tone * 1.15))
    }
  }

  #tint(set: Color[], x: number, z: number) {
    const { areaPoints: M, half, area } = this.#land, k = Math.round((z + half) / 8) * M + Math.round((x + half) / 8)
    TINT.copy(set[0]!)
    for (let n = 0; n < 4; n++) { const w = area[n * M * M + k]! / 255; if (w) { TINT.r += (set[n + 1]!.r - set[0]!.r) * w; TINT.g += (set[n + 1]!.g - set[0]!.g) * w; TINT.b += (set[n + 1]!.b - set[0]!.b) * w } }
    return TINT
  }
}

// 1株は葉5枚。どちらから見ても地面と同じ明るさになるよう、向きは全部上にする
function tuft() {
  const pos: number[] = [], color: number[] = []
  for (let n = 0; n < 5; n++) {
    const a = n * 2.4, c = Math.cos(a), s = Math.sin(a), lean = n ? .55 : .1, high = [1, .8, .9, .65, .75][n]!, w = .13
    const root = [c * .12, s * .12] as const, left = [root[0] - s * w, 0, root[1] + c * w], right = [root[0] + s * w, 0, root[1] - c * w]
    pos.push(...left, ...right, root[0] + c * lean, high, root[1] + s * lean)
    color.push(.5, .5, .5, .5, .5, .5, 1.25, 1.25, 1.15)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new Float32BufferAttribute(pos.map((_, k) => k % 3 === 1 ? 1 : 0), 3))
  return g
}
// 遠いほど縮める。more = そのほかの動き
function shrink<T extends Material>(material: T, more: string) {
  material.side = DoubleSide
  material.onBeforeCompile = s => {
    s.uniforms.clock = clock
    s.vertexShader = 'uniform float clock;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 spot = instanceMatrix[3].xz;
      ${more}
      transformed *= 1. - smoothstep(${(REACH * .6).toFixed(1)}, ${(REACH * .98).toFixed(1)}, distance(spot, cameraPosition.xz));`)
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifndef FLAT_SHADED\nnormal *= faceDirection;\n#endif')
  }
  material.customProgramCacheKey = () => 'cover' + more
  return material
}
const TINT = new Color(), AT = new Vector3(), SIZE = new Vector3(), UP = new Vector3(0, 1, 0), TURN = new Quaternion(), M = new Matrix4()
