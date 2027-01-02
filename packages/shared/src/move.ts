// 人の動き。1つの操作で1刻み進める。サーバーと画面の先読みが同じこれを使う。数字は content/body.json。
import { cheat } from '#cheat/hook.ts'
import body from '#content/body.json' with { type: 'json' }
import type { Box, Boxes } from './boxes.ts'
import { climb } from './climb.ts'
import { BUTTON, TICK, type Body, type Step } from './protocol.ts'
import type { Thing } from './settle.ts'

// 立てる所。地面の高さと箱。wells = 水をくめる井戸、settled = 家を建ててよい土地か (無ければどこでも)
export interface Place { height(x: number, z: number): number; boxes: Boxes; wells?: Thing[]; settled?(x: number, z: number): boolean }

const DT = 1 / TICK, R = body.radius, FOOT = body.foot, UP = body.stepUp, AIR = body.airUp, G = body.gravity
const JUMP = Math.sqrt(2 * G * body.jump), STEEP = Math.tan(body.steep * Math.PI / 180), AHEAD = .4, ACROSS = .2

export function newBody(x: number, z: number, { height, boxes }: Place): Body {
  // 足がのる高さ。体がつかえるなら、その上
  const [toe, wide] = [FOOT, R].map(r => Math.max(height(x, z), boxes.floor(x, z, r, Infinity))) as [number, number], y = boxes.near(x, z, R, toe + UP, toe + body.stand.height).length ? wide : toe
  return { x: Math.fround(x), y: Math.fround(y), z: Math.fround(z), vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, crouch: false, ground: true }
}

// 足が y の体に重なる箱。頭より上から始まる箱 (天井) は、真上だけを見る。階段を登るとき、上の床の縁に頭がつかえない
const HEAD = 1.4, CROWN = .1      // 天井とみなす、足からの高さと、そのときの体の太さ (m)
// 足がのる段の高さ。跳んでいる間は低くし、跳んで登れる高さを変えない
const upOf = ({ ground }: { ground: boolean }) => ground ? UP : AIR
function touching({ x, z, ground }: { x: number; z: number; ground: boolean }, y: number, tall: number, boxes: Boxes) {
  const over = ({ low, high }: Box) => x > low[0] - CROWN && x < high[0] + CROWN && z > low[2] - CROWN && z < high[2] + CROWN
  return boxes.near(x, z, R, y + upOf({ ground }), y + tall).filter(b => b.low[1] < y + HEAD || over(b))
}
// 体が入りこんでいる箱
export const trapped = (b: Body, { boxes }: Place): Box[] => touching(b, b.y, (b.crouch ? body.crouch : body.stand).height, boxes)

export function move(b: Body, i: Step, place: Place) {
  if (cheat.fly?.(b, i, place)) return      // チート
  const { boxes } = place, hits = (y: number, tall: number) => touching(b, y, tall, boxes).length > 0
  b.yaw = i.yaw
  b.pitch = i.pitch
  // 頭の上がふさがっている間は、立てない
  b.crouch = (i.buttons & BUTTON.crouch) !== 0 || b.crouch && hits(b.y, body.stand.height)
  const tall = (b.crouch ? body.crouch : body.stand).height
  const rung = climb(b, i, boxes, DT)
  if (rung) b.ground = false
  if (i.buttons & BUTTON.jump && b.ground && slope(b, place) < STEEP) { b.vy = JUMP; b.ground = false }

  // 斜めでも速くならない
  const speed = (b.crouch || rung ? body.speed.crouch : i.buttons & BUTTON.run && !(i.buttons & BUTTON.aim) ? body.speed.run : body.speed.walk) / Math.max(1, Math.hypot(i.right, i.ahead))
  const c = Math.cos(i.yaw), s = Math.sin(i.yaw), grip = 1 - Math.exp(-DT * (b.ground || rung ? body.grip.ground : body.grip.air))
  b.vx += ((i.right * c - i.ahead * s) * speed - b.vx) * grip
  b.vz += ((-i.right * s - i.ahead * c) * speed - b.vz) * grip
  if (rung && !rung.free) { b.vx = rung.vx; b.vz = rung.vz }

  const { x, z } = b, floorHere = () => footing(b, tall, place)
  slide(b, place)
  push(b, tall, boxes)
  let floor = floorHere()
  // 押し出せない角と、段に上がると頭がつかえる所には、入らない
  if (hits(b.y, tall) || floor.y > b.y && hits(floor.y, tall)) {
    b.x = x; b.z = z; b.vx = b.vz = 0
    floor = floorHere()
  }

  // 下り坂と低い段では浮かない
  if (b.ground && floor.y >= b.y - UP) { b.y = floor.y; b.vy = 0 }
  else {
    // 縁から足が外れた。体が箱に入る前に、外へずらす
    if (!rung) { b.x += (floor.x - b.x) * SLIP; b.z += (floor.z - b.z) * SLIP }
    b.ground = false
    let up = rung ? rung.up : b.vy * DT - G * DT * DT / 2
    b.vy = rung ? 0 : b.vy - G * DT
    if (up > 0 && hits(b.y, tall + up)) { up = 0; b.vy = 0 }      // 頭が天井に当たる
    b.y += up
    if (b.y <= floor.y) { b.y = floor.y; b.vy = 0; b.ground = true }
  }
  push(b, tall, boxes)
  // 通信で送る細かさにそろえ、先読みとサーバーを同じ値にする
  for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const) b[k] = Math.fround(b[k])
}

// 足がのる高さと、そこへ落ちるときに体が箱から出る場所。足が縁から外れたら落ちるが、体がつかえる細いすき間と、深い海へは落ちない
const SLIP = .4      // 1刻みで外へずれる割合
function footing(b: Body, tall: number, { height, boxes }: Place): { x: number; y: number; z: number } {
  const ground = height(b.x, b.z), [toe, wide] = [FOOT, R].map(r => Math.max(ground, boxes.floor(b.x, b.z, r, b.y + upOf(b)))) as [number, number]
  if (wide <= toe) return { x: b.x, y: toe, z: b.z }
  const slip = { ...b, y: b.ground && toe >= b.y - UP ? toe : Math.max(toe, wide - upOf(b) - .01) }
  push(slip, tall, boxes)
  return touching(slip, slip.y, tall, boxes).length || sinks(slip.x, slip.z, b.y, { height, boxes }) ? { x: b.x, y: wide, z: b.z } : { x: slip.x, y: toe, z: slip.z }
}

// 足もとの坂。急な所を跳び続けて登れないようにする。箱の上なら0
function slope({ x, y, z }: Body, { height }: Place) {
  if (y > height(x, z) + .05) return 0
  return grade(x, z, height)
}
const grade = (x: number, z: number, height: Place['height']) =>
  Math.hypot(height(x + AHEAD, z) - height(x - AHEAD, z), height(x, z + AHEAD) - height(x, z - AHEAD)) / (2 * AHEAD)

// 足の下に床の無い、深い海か
const sinks = (x: number, z: number, y: number, { height, boxes }: Place) => height(x, z) < -body.wade && boxes.floor(x, z, FOOT, y + UP) < -body.wade

// 急な坂は登れず、海は胸までで止まる (足の下に岸壁や船の床があれば、深い海の上も歩ける)。進めない向きだけを消し、横へは滑る
function slide(b: Body, place: Place) {
  let dx = b.vx * DT, dz = b.vz * DT
  if (!canGo(b, dx, dz, place)) {
    const far = Math.hypot(dx, dz), x = b.x + dx / far * AHEAD, z = b.z + dz / far * AHEAD, { height } = place
    const gx = height(x + .5, z) - height(x - .5, z), gz = height(x, z + .5) - height(x, z - .5), t = (dx * gx + dz * gz) / (gx * gx + gz * gz || 1)
    dx -= gx * t
    dz -= gz * t
    if (!canGo(b, dx, dz, place)) dx = dz = 0
    b.vx = dx / DT
    b.vz = dz / DT
  }
  b.x += dx
  b.z += dz
}

function canGo({ x, y, z, ground }: Body, dx: number, dz: number, place: Place) {
  const { height } = place
  const far = Math.hypot(dx, dz)
  if (far < 1e-6) return true
  const here = height(x, z), next = height(x + dx, z + dz)
  if ((next < here || y > here + .05) && sinks(x + dx, z + dz, y, place)) return false
  if (y > here + .05) return next < y + upOf({ ground })      // 箱の上か、空中
  // 急な所をななめに進んでも登れない。横へ進むだけなら行ける
  const ax = x + dx / far * AHEAD, az = z + dz / far * AHEAD
  return height(ax, az) - here <= ACROSS * AHEAD || grade(ax, az, height) <= STEEP || !ground && y > next + .05
}

// 箱にめりこんだ分を、いちばん深い所から順に押し出す。角は丸くまわれる
function push(b: Body, tall: number, boxes: Boxes) {
  for (let n = 0; n < 4; n++) {
    let deep = 0, nx = 0, nz = 0
    for (const { low, high } of touching(b, b.y, tall, boxes)) {
      const dx = b.x - Math.max(low[0], Math.min(high[0], b.x)), dz = b.z - Math.max(low[2], Math.min(high[2], b.z)), d = Math.hypot(dx, dz)
      // 真ん中まで箱の中なら、いちばん近い面へ出す
      const sides: [number, number, number][] = d ? [[R - d, dx / d, dz / d]] : [[b.x - low[0] + R, -1, 0], [high[0] - b.x + R, 1, 0], [b.z - low[2] + R, 0, -1], [high[2] - b.z + R, 0, 1]]
      const [far, x, z] = sides.reduce((p, q) => q[0] < p[0] ? q : p)
      if (far > deep) { deep = far; nx = x; nz = z }
    }
    if (!deep) return
    b.x += nx * deep
    b.z += nz * deep
    const into = Math.min(0, b.vx * nx + b.vz * nz)
    b.vx -= into * nx
    b.vz -= into * nz
  }
}
