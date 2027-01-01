// 自然の高さ。海岸線から内へ上げ、丘や窪地を順に足し、雨で削る。
import { BANK, PONDS, ashore } from '#shared/water.ts'
import { makeHarbor } from './harbor.mjs'
import { clamp, hash, layers, mix, ridges, smooth } from './noise.mjs'

export function makeLand(plan, shape, { N, STEP, HALF }) {
  const h = new Float32Array(N * N), rock = new Float32Array(N * N), { seed } = plan
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF
    const coast = shape.coast(x, z), inland = smooth(-4, 22, coast)
    let [y, r] = base(coast, shape.beach(x, z), x, z, seed)
    if (!inland) { h[j * N + i] = y; continue }
    const wx = x + layers(x / 60, z / 60, seed + 20, 3) * 26, wz = z + layers(x / 60, z / 60, seed + 30, 3) * 26
    for (const s of plan.land.steps) {
      const a = (s.turn ?? 0) * Math.PI / 180, dx = wx - s.at[0], dz = wz - s.at[1]
      const d = Math.hypot((dx * Math.cos(a) + dz * Math.sin(a)) / (s.long ?? 1), dz * Math.cos(a) - dx * Math.sin(a)) / s.r
      if (d >= 1) continue
      const w = (1 - smooth(s.flat ?? 0, 1, d)) * inland
      if (s.to !== undefined) { y = mix(y, s.to + (s.to > 0 ? layers(x / 50, z / 50, seed + 40, 3) * 1.2 : 0), w); continue }
      const rough = s.rough ?? 0, size = clamp(s.r * .55, 40, 90)
      y += s.add * w * (1 - rough + rough * 1.5 * ridges(x / size, z / size, seed + 50))
      if (rough > .5) r = Math.max(r, w * rough)
    }
    h[j * N + i] = y
    rock[j * N + i] = r
  }
  rain(h, rock, N, seed)
  makeHarbor(h, plan, { N, STEP, HALF })
  for (const pad of plan.pads.list) level(h, pad, plan.pads.edge, { N, STEP, HALF })
  for (const pond of PONDS) dig(h, pond, { N, STEP, HALF })
  return h
}

// 建物を置く四角を、その中の平均の高さにそろえる。外へ向かって、なだらかに戻す
function level(h, [x, z, w, d], edge, { N, STEP, HALF }) {
  const cells = []
  let sum = 0, inside = 0
  for (let j = Math.floor((z - d / 2 - edge + HALF) / STEP); j <= (z + d / 2 + edge + HALF) / STEP; j++) for (let i = Math.floor((x - w / 2 - edge + HALF) / STEP); i <= (x + w / 2 + edge + HALF) / STEP; i++) {
    const k = j * N + i, far = Math.hypot(Math.max(0, Math.abs(i * STEP - HALF - x) - w / 2), Math.max(0, Math.abs(j * STEP - HALF - z) - d / 2))
    cells.push([k, far])
    if (!far) { sum += h[k]; inside++ }
  }
  for (const [k, far] of cells) h[k] = mix(sum / inside, h[k], smooth(0, edge, far))
}

// 池を掘る。水ぎわから中へ深くし、外は低い岸にして、まわりへ戻す
function dig(h, pond, { N, STEP, HALF }) {
  const [x, z] = pond.at, wide = Math.max(...pond.wide) * 2 + BANK * 2
  for (let j = Math.floor((z - wide + HALF) / STEP); j <= (z + wide + HALF) / STEP; j++) for (let i = Math.floor((x - wide + HALF) / STEP); i <= (x + wide + HALF) / STEP; i++) {
    const k = j * N + i, far = ashore(pond, i * STEP - HALF, j * STEP - HALF)
    if (far < BANK) h[k] = far < 0 ? pond.level - pond.deep * (1 - Math.exp(far / 2)) : mix(pond.level + Math.min(.4, far * .3), h[k], smooth(1.5, BANK, far))
  }
}

// 海岸だけで決まる高さと、岩の割合
function base(d, beach, x, z, seed) {
  const plain = 11.5 + 7 * layers(x / 230, z / 230, seed + 2, 2) + 2 * layers(x / 60, z / 60, seed + 5, 3)
  const deep = d < 0 ? Math.max(-42, -.16 * -d - 1.2 * smooth(0, 60, -d)) : 0
  const soft = d < 0 ? Math.max(-42, d * .05 - .11 * Math.max(0, -d - 70)) : Math.min(d, 48) * .05 + Math.max(0, plain - 2.4) * smooth(36, 210, d)
  const cliff = d < -10 ? deep - 5 : mix(-5 + deep, plain + (5 * layers(x / 80, z / 80, seed + 8, 2) + 3) * (1 - smooth(40, 170, d)), smooth(-10, 15, d))
  return [mix(cliff, soft, smooth(.15, .75, beach)), (1 - beach) * (1 - smooth(6, 40, d)) * .35]
}

// 雨粒を落とし、岩の所だけ谷を刻む
function rain(h, rock, N, seed) {
  const DROPS = 550000, LIFE = 48
  const slope = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * N + i, a = h[k], b = h[k + 1], c = h[k + N], d = h[k + N + 1]
    return [mix(b - a, d - c, v), mix(c - a, d - b, u), mix(mix(a, b, u), mix(c, d, u), v), k, u, v]
  }
  for (let n = 0; n < DROPS; n++) {
    let x = 2 + hash(n, 1, seed) / 2 ** 32 * (N - 4), y = 2 + hash(n, 2, seed) / 2 ** 32 * (N - 4), dx = 0, dy = 0, speed = 1, water = 1, soil = 0
    if (rock[Math.floor(y) * N + Math.floor(x)] < .05) continue
    for (let t = 0; t < LIFE; t++) {
      const [gx, gy, now, k, u, v] = slope(x, y)
      dx = dx * .1 - gx * .9; dy = dy * .1 - gy * .9
      const l = Math.hypot(dx, dy)
      if (l < 1e-6) break
      x += dx /= l; y += dy /= l
      if (x < 2 || y < 2 || x > N - 3 || y > N - 3) break
      const fall = slope(x, y)[2] - now, room = Math.max(-fall, .02) * speed * water * 5
      let move = fall > 0 ? -Math.min(fall, soil) : soil > room ? -(soil - room) * .3 : Math.min((room - soil) * .25, -fall) * Math.min(1, rock[k] * 1.5)
      soil += move
      h[k] -= move * (1 - u) * (1 - v); h[k + 1] -= move * u * (1 - v); h[k + N] -= move * (1 - u) * v; h[k + N + 1] -= move * u * v
      speed = Math.sqrt(Math.max(.01, speed * speed - fall * 1.5)); water *= .97
      if (now < -1) break
    }
  }
}
