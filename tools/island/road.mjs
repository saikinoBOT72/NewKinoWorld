// 施設の平らな敷地と、道。道は坂をゆるめてから、地面を切ったり盛ったりする。
import { mix, smooth } from './noise.mjs'

export function makeRoads(plan, h, grid) {
  const { N, STEP, HALF, at } = grid, spots = {}, away = new Float32Array(N * N).fill(1e9), pad = new Uint8Array(N * N)
  for (const [id, p] of Object.entries(plan.places)) {
    const y = Math.round(at(h, ...p.at) * 2) / 2      // 高さはマス (50cm) にそろえる
    near(p.at, p.r + 40, (k, d) => {
      const w = 1 - smooth(p.r, p.r + 6 + Math.abs(h[k] - y) * 3, d)
      h[k] = mix(h[k], y, w)
      if (d < p.r) pad[k] = 1
    })
    spots[id] = { at: p.at, y }
  }
  for (const [id, p] of Object.entries(plan.roads.nodes)) spots[id] = { at: p, y: at(h, ...p) }

  const lines = plan.roads.lines.map(l => {
    const pts = curve(l.map(p => typeof p === 'string' ? spots[p].at : p), STEP), a = spots[l[0]].y, b = spots[l.at(-1)].y
    const ys = pts.map(p => at(h, ...p))
    ys[0] = a; ys[ys.length - 1] = b
    for (let t = 0; t < 200; t++) for (let i = 1; i < ys.length - 1; i++) ys[i] = (ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4
    const most = plan.roads.steepest * STEP
    for (let t = 0; t < 4000; t++) {
      let left = 0
      for (let i = 1; i < ys.length; i++) {
        const over = Math.abs(ys[i] - ys[i - 1]) - most
        if (over <= 1e-4) continue
        const s = Math.sign(ys[i] - ys[i - 1]) * over, one = i === 1, two = i === ys.length - 1
        if (!one) ys[i - 1] += two ? s : s / 2
        if (!two) ys[i] -= one ? s : s / 2
        left = Math.max(left, over)
      }
      if (!left) break
    }
    return { name: `${l[0]}→${l.at(-1)}`, pts, ys }
  })

  // 近くの道の高さを、近いほど強く混ぜる
  const sum = new Float64Array(N * N), all = new Float64Array(N * N)
  for (const { pts, ys } of lines) {
    const best = new Map()
    pts.forEach((p, i) => near(p, 34, (k, d) => { if (d < (best.get(k)?.[0] ?? 1e9)) best.set(k, [d, ys[i]]) }))
    for (const [k, [d, y]] of best) {
      const w = 1 / (d * d + 1) ** 2
      sum[k] += w * y; all[k] += w
      away[k] = Math.min(away[k], d)
    }
  }
  const half = plan.roads.width / 2
  for (let k = 0; k < N * N; k++) if (all[k] && !pad[k]) {
    const y = sum[k] / all[k]
    h[k] = mix(h[k], y, 1 - smooth(half + .7, half + 5 + Math.abs(h[k] - y) * 2, away[k]))
  }
  return { spots, lines, pad, road: k => away[k] < half + .3 }

  function near([x, z], r, put) {
    const i0 = Math.max(0, Math.ceil((x - r + HALF) / STEP)), i1 = Math.min(N - 1, Math.floor((x + r + HALF) / STEP))
    const j0 = Math.max(0, Math.ceil((z - r + HALF) / STEP)), j1 = Math.min(N - 1, Math.floor((z + r + HALF) / STEP))
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(i * STEP - HALF - x, j * STEP - HALF - z)
      if (d < r) put(j * N + i, d)
    }
  }
}

// 決めた点を通るなめらかな線を、step おきの点にする
function curve(p, step) {
  const out = []
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], d = p[i + 2] ?? c, n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n, q = v => .5 * (2 * b[v] + (c[v] - a[v]) * t + (2 * a[v] - 5 * b[v] + 4 * c[v] - d[v]) * t * t + (3 * b[v] - a[v] - 3 * c[v] + d[v]) * t ** 3)
      out.push([q(0), q(1)])
    }
  }
  return [...out, p.at(-1)]
}
