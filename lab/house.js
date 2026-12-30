// 約300枚の家を1軒組む。5×5枚、4階建て。位置は全部マス (50cm) の上。
const N = 5, FLOORS = 4, W = 1.5, H = 3
const STYLES = [['stone', 'stone', 'wood', 'wood'], ['wood', 'wood', 'wood', 'wood'], ['metal', 'metal', 'metal', 'metal'], ['stone', 'metal', 'metal', 'wood'], ['stone', 'stone', 'stone', 'metal']]
const THINGS = ['prop_workbench', 'prop_furnace', 'prop_storage_small', 'prop_storage_large', 'prop_sleeping_bag', 'prop_research_table', 'prop_base_cabinet', 'prop_drum_plain']

export function house(number, random) {
  const out = [], style = STYLES[number % STYLES.length]
  const add = (name, x, y, z, turn = 0) => out.push({ name, x, y, z, turn })
  const at = i => (i - (N - 1) / 2) * W, edge = N * W / 2
  const stairs = k => ({ i: k % 2 ? 0 : N - 1, j: 1 })      // 階ごとに左右を入れかえる。奥行き2枚分
  const isStairs = (k, i, j) => k >= 0 && k < FLOORS && i === stairs(k).i && (j === stairs(k).j || j === stairs(k).j + 1)

  for (let k = 0; k <= FLOORS; k++) {
    const mat = style[Math.min(k, FLOORS - 1)], y = .5 + k * H
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++)
      if (!isStairs(k - 1, i, j)) add(`building_floor_${mat}`, at(i), y - .5, at(j))
    if (k === FLOORS) break

    const s = stairs(k)
    add('building_stairs_wood', at(s.i), y, at(s.j) + W / 2)
    for (let side = 0; side < 4; side++) for (let i = 0; i < N; i++) {
      const turn = side * Math.PI / 2, c = Math.cos(turn), n = Math.sin(turn), a = at(i)
      const door = k === 0 && side === 0 && i === 2, r = random()
      const name = door ? `building_wall_doorway_${mat}` : k && r < .25 ? `building_wall_window_${mat}` : `building_wall_${mat}`
      add(name, a * c + edge * n, y, -a * n + edge * c, turn)
      if (door) add('building_door_scrap', a - .52, y, edge, 1.2)
    }
    // 部屋の仕切り。階段のまわりは空ける
    for (let i = 1; i < N; i++) for (let j = 0; j < N; j++) for (const turn of [0, Math.PI / 2]) {
      const [a, b] = turn ? [[i, j], [i - 1, j]] : [[j, i], [j, i - 1]]
      const r = random()
      if ([a, b].some(c => isStairs(k, ...c) || isStairs(k - 1, ...c)) || r > .66) continue
      const x = turn ? at(i) - W / 2 : at(j), z = turn ? at(j) : at(i) - W / 2
      add(r < .25 ? `building_wall_doorway_${mat}` : `building_wall_${mat}`, x, y, z, turn)
    }
    for (let n = 0; n < 2; n++) {
      const i = 1 + Math.floor(random() * 3), j = Math.floor(random() * N)
      add(THINGS[Math.floor(random() * THINGS.length)], at(i), y, at(j), Math.floor(random() * 4) * Math.PI / 2)
    }
  }
  // 屋上に、2枚で山になる屋根
  for (let i = 0; i < N; i++) {
    add('building_roof_wood', at(i), .5 + FLOORS * H, at(1))
    add('building_roof_wood', at(i), .5 + FLOORS * H, at(0), Math.PI)
  }
  return out
}
