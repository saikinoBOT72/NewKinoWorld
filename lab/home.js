// 坂の上の家の見本。部屋の並びから、床、壁、戸口、階段、足、角の柱を自動で決める。位置は全部マス (50cm) の上。
import * as THREE from 'three'

const W = 1.5, H = 3, DEEP = 3, STEP = .5
// rooms = 階ごとの部屋の並び。上の行ほど坂の上。# 部屋、S 階段の下り口、s その奥、. 無し。mats = 階ごとの材料
// open = 外の戸口 [階, 列, 行, 向き]。向き 0 手前、1 右、2 奥、3 左。列の * は、地面がいちばん高い列。坂の上の側は床と地面が近いので、玄関はそこ
export const PLANS = [
  { name: '木', mats: ['wood', 'wood'], open: [[0, '*', 0, 2], [1, 1, 2, 0]],
    rooms: [['####', 's###', 'S###', '###.'], ['###.', '###.', '###.', '....']] },
  { name: '石と木', mats: ['stone', 'wood'], open: [[0, '*', 0, 2], [1, 1, 1, 0]],
    rooms: [['#####', '####s', '####S', '#####'], ['#####', '#####', '..###', '.....']] },
  { name: '段ちがい', mats: ['stone', 'metal', 'wood'], open: [[1, '*', 0, 2], [1, 2, 5, 0], [2, 1, 2, 0]],
    rooms: [['....', '....', '....', '####', 's###', 'S###', '####'], ['####', '###s', '###S', '####', '####', '####', '....'], ['####', '####', '####', '....', '....', '....', '....']] },
]
const SIDE = [[0, 1], [1, 0], [0, -1], [-1, 0]]

// 家を [x, z] に、向き turn (90度ずつ) で置く。置けなければ why に理由
export function home(plan, [x0, z0], turn, height) {
  const { rooms, mats } = plan, rows = rooms[0].length, cols = rooms[0][0].length, items = [], c = Math.round(Math.cos(turn * Math.PI / 2)), s = Math.round(Math.sin(turn * Math.PI / 2))
  const cell = (k, i, j) => rooms[k]?.[j]?.[i] ?? '.', has = (k, i, j) => cell(k, i, j) !== '.', base = (k, i, j) => has(k, i, j) && !rooms.some((_, n) => n < k && has(n, i, j))
  const world = (x, z) => [x0 + x * c + z * s, z0 - x * s + z * c]
  // 列と行の番号 → 家の中の位置 (m)。半分の端数はマスの境目
  const X = i => (i + .5 - cols / 2) * W, Z = j => (j + .5 - rows / 2) * W
  const each = f => rooms.forEach((_, k) => { for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) f(k, i, j) })

  // 床は、いちばん高い地面より上の、いちばん低いマス。足がとどかなければ置けない
  let top = -Infinity, low = Infinity
  each((k, i, j) => {
    if (!base(k, i, j)) return
    for (const a of [-.5, 0, .5]) for (const b of [-.5, 0, .5]) {
      const h = height(...world(X(i + a), Z(j + b))) - k * H
      top = Math.max(top, h); low = Math.min(low, h)
    }
  })
  const y0 = Math.ceil((top + .03) / STEP) * STEP - STEP, need = y0 - low
  if (need > DEEP) return { why: `足が ${need.toFixed(1)}m 要る`, need }

  // 段差がいちばん小さい所を玄関にする
  const open = plan.open.map(([k, i, j, side]) => [k, i !== '*' ? i : [...rooms[k][j]].map((_, n) => [height(...world(X(n), Z(j - .8))), n]).sort((a, b) => b[0] - a[0])[0][1], j, side])
  const add = (name, x, y, z, side = 0, swing = 0) => {
    const [a, b] = world(x, z), t = (turn + side) * Math.PI / 2 + swing
    items.push({ name: `building_${name}`, x: a, y: y0 + y, z: b, turn: (turn + side) % 4, matrix: new THREE.Matrix4().makeRotationY(t).setPosition(a, y0 + y, b) })
  }
  const walls = new Map(), corner = (k, i, j) => `${k},${i},${j}`
  const meet = (k, i, j, dir, mat) => { const key = corner(k, i, j); if (!walls.has(key)) walls.set(key, {}); walls.get(key)[dir] = mat }
  each((k, i, j) => {
    const mat = mats[k], y = k * H + STEP
    if (!has(k, i, j)) {
      if (has(k - 1, i, j) && !/s/i.test(cell(k - 1, i, j))) add(`floor_${mats[k - 1]}`, X(i), y - STEP, Z(j))      // 平らな屋根
      return
    }
    if (!/s/i.test(cell(k - 1, i, j)) || k === 0) add(`floor_${mat}`, X(i), y - STEP, Z(j))
    if (!rooms[k + 1]) add(`floor_${mat}`, X(i), y + H - STEP, Z(j))
    if (cell(k, i, j) === 'S') add('stairs', X(i), y, Z(j - .5))
    SIDE.forEach(([a, b], side) => {
      const x = X(i + a / 2), z = Z(j + b / 2)
      if (has(k, i + a, j + b)) return
      const door = open.some(d => d[0] === k && d[1] === i && d[2] === j && d[3] === side), buried = has(k + 1, i + a, j + b) && base(k + 1, i + a, j + b)
      const window = !door && !buried && mat === 'wood' && (i * 5 + j * 3 + k * 7 + side) % 4 === 1
      add(door ? `wall_doorway_${mat}` : window ? 'wall_window' : `wall_${mat}`, x, y, z, side)
      if (door) add('door_iron', x - .52 * b, y, z + .52 * a, side, 1.7)
      // 壁の両端が集まる角を覚える
      const [p, q] = [i + (a + 1) / 2, j + (b + 1) / 2]
      if (a) { meet(k, p, q - .5, 'z+', mat); meet(k, p, q + .5, 'z-', mat) } else { meet(k, p - .5, q, 'x+', mat); meet(k, p + .5, q, 'x-', mat) }
    })
  })
  const place = (name, key, y) => { const [k, i, j] = key.split(',').map(Number); add(name, (i - cols / 2) * W, k * H + y, (j - rows / 2) * W) }
  // 壁が直角に2枚だけ集まれば柱、まっすぐなら継ぎ目の細い柱
  for (const [key, m] of walls) {
    const mat = Object.values(m)[0], n = Object.keys(m).length, line = m['x+'] && m['x-'] || m['z+'] && m['z-']
    if (n === 2 && !line) place(`post_${mat}`, key, STEP)
    else if (line) place(`seam_${mat}`, key, STEP)
  }
  // 足の柱。土台の角と、両端から3mおきの点。土にうまる所には付けない
  const even = (i, all) => (i * 2 <= all ? i : all - i) % 2 === 0
  for (let k = 0; k < rooms.length; k++) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const n = [[0, 0], [1, 0], [0, 1], [1, 1]].filter(([a, b]) => base(k, i - a, j - b)).length, x = (i - cols / 2) * W, z = (j - rows / 2) * W
    if (n && (n % 2 || even(i, cols) && even(j, rows)) && height(...world(x, z)) < y0 + k * H) add(`leg_${mats[k]}`, x, k * H, z)
  }
  return { items, need, floor: y0 + STEP }
}
