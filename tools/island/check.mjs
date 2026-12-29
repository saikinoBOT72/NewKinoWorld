// 島の検査。広さ、地域の割合、家を建てられる所、歩いて行けるか、目印が見えるか、道の坂。
export function checkIsland(plan, { h, kind, weight, roads }, { N, STEP, HALF, at }) {
  const bad = [], say = [], cell = STEP * STEP, names = Object.keys(plan.regions)
  const need = (ok, text) => { (ok ? say : bad).push(text) }

  let land = 0, top = 0, low = 0
  const share = new Float64Array(names.length)
  for (let k = 0; k < N * N; k++) {
    top = Math.max(top, h[k]); low = Math.min(low, h[k])
    if (h[k] <= 0) continue
    land++
    names.forEach((_, n) => { share[n] += weight(k, n) / 255 })
  }
  const km = land * cell / 1e6, parts = [...share].map(s => s / land), waste = 1 - parts.reduce((a, b) => a + b)
  need(km > 3 && km < 3.7, `陸 ${km.toFixed(2)}km²、いちばん高い ${top.toFixed(0)}m、深い ${low.toFixed(0)}m`)
  need(waste > .55 && waste < .66, `荒廃 ${(waste * 100).toFixed(0)}% ` + names.map((n, i) => `${n} ${(parts[i] * 100).toFixed(0)}%`).join(' '))

  // 家を建てられる所: 7.5m四方で高さの差が2m以内 (足の伸びる限り)
  const flat = (i, j) => {
    let a = 1e9, b = -1e9
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) {
      const k = (j + v) * N + i + u
      if (kind[k] > 1) return false
      a = Math.min(a, h[k]); b = Math.max(b, h[k])
    }
    return a > .8 && b - a <= 2
  }
  const count = (i0, i1, j0, j1) => {
    let all = 0, ok = 0
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (h[j * N + i] > 0) { all++; ok += flat(i, j) }
    return [all * cell, ok * cell]
  }
  const [, wide] = count(2, N - 2, 2, N - 2), { corner, size, spawns } = plan.start, i0 = (corner[0] + HALF) / STEP, j0 = (corner[1] + HALF) / STEP
  const [part, ready] = count(i0, i0 + size / STEP, j0, j0 + size / STEP)
  need(wide / (land * cell) > .5, `家を建てられる所 ${(wide / land / cell * 100).toFixed(0)}%`)
  need(part > 85000 && ready > 50000, `最初の土地: 陸 ${(part / 1e4).toFixed(1)}ha、建てられる ${(ready / 1e4).toFixed(1)}ha`)

  // 浜から、45度より急な所を通らずに行けるか
  const seen = new Uint8Array(N * N), index = ([x, z]) => Math.round((z + HALF) / STEP) * N + Math.round((x + HALF) / STEP), queue = [index(spawns[0])]
  seen[queue[0]] = 1
  while (queue.length) {
    const k = queue.pop()
    for (const n of [k - 1, k + 1, k - N, k + N]) if (!seen[n] && h[n] > -1 && Math.abs(h[n] - h[k]) < STEP) { seen[n] = 1; queue.push(n) }
  }
  let walk = 0
  for (let k = 0; k < N * N; k++) if (h[k] > 0 && seen[k]) walk++
  const lost = [...Object.values(plan.places), ...spawns.map(at => ({ at, name: '浜' }))].filter(p => !seen[index(p.at)])
  need(!lost.length, lost.length ? `歩いて行けない: ${lost.map(p => p.name)}` : `歩ける陸 ${(walk / land * 100).toFixed(0)}% (残りは離れ島と、がけ)`)
  for (const s of spawns) need(at(h, ...s) > .5 && at(h, ...s) < 3.5, `浜の高さ ${at(h, ...s).toFixed(1)}m`)

  // 目印: 荒廃した世界の地面 (目線) から、施設のてっぺんが見える割合。木は数えない
  const marks = Object.values(plan.places).filter(p => p.tall), sight = [0, 0]
  for (let j = 8; j < N - 8; j += 20) for (let i = 8; i < N - 8; i += 20) {
    const k = j * N + i
    if (h[k] < 1 || !seen[k] || names.reduce((s, _, n) => s + weight(k, n), 0) > 128) continue
    const x = i * STEP - HALF, z = j * STEP - HALF, y = h[k] + 1.75
    sight[0]++
    sight[1] += marks.some(m => {
      const goal = at(h, ...m.at) + m.tall - 1, d = Math.hypot(m.at[0] - x, m.at[1] - z), steps = Math.ceil(d / 5)
      for (let s = 1; s < steps - 2; s++) { const t = s / steps; if (at(h, x + (m.at[0] - x) * t, z + (m.at[1] - z) * t) > y + (goal - y) * t) return false }
      return true
    })
  }
  need(sight[1] / sight[0] > .9, `目印が見える所 ${(sight[1] / sight[0] * 100).toFixed(0)}%`)

  let steep = [0], long = 0
  for (const { name, ys } of roads.lines) for (let i = 1; i < ys.length; i++) {
    const g = Math.abs(ys[i] - ys[i - 1]) / STEP
    long += STEP
    if (g > steep[0]) steep = [g, name]
  }
  need(steep[0] <= plan.roads.steepest + .02, `道 ${(long / 1000).toFixed(1)}km、いちばん急な坂 ${(steep[0] * 100).toFixed(0)}% (${steep[1]})`)
  return { bad, say }
}
