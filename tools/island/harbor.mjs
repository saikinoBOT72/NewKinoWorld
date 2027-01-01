// 港の土台。前の海を掘り、岸壁の四角を平らにし、石の堤をのばす。content/island.json の harbor。切り立った縁は、岸壁のモデル (building_quay_wall) が隠す。
import { layers, mix, smooth } from './noise.mjs'

const far = ([x, z, w, d], u, v) => Math.hypot(Math.max(0, Math.abs(u - x) - w / 2), Math.max(0, Math.abs(v - z) - d / 2))

export function makeHarbor(h, { harbor, seed }, { N, STEP, HALF }) {
  const { top, deep, edge, basins, quays, mole } = harbor, all = [...basins, ...quays, mole], reach = edge * 2
  const [i0, j0, i1, j1] = [[0, -1, Math.min], [1, -1, Math.min], [0, 1, Math.max], [1, 1, Math.max]].map(([k, s, pick]) => Math.round((pick(...all.map(r => r[k] + s * r[k + 2] / 2)) + s * reach + HALF) / STEP))
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = i * STEP - HALF, z = j * STEP - HALF, k = j * N + i, sea = Math.min(...basins.map(b => far(b, x, z))), quay = Math.min(...quays.map(q => far(q, x, z)))
    let y = h[k]
    if (quay) y = Math.min(y, mix(deep, y, smooth(0, reach, sea)))
    if (!quay) y = top
    else if (sea) y = mix(top, y, smooth(0, edge, quay))
    const bank = mix(top - .3 + layers(x / 7, z / 7, seed + 70, 2) * .5, deep, smooth(0, edge * 1.6, far(mole, x, z)))      // 石積みは、歩いて海へ下りられる坂
    h[k] = quay ? Math.max(y, bank) : y
  }
}

// 地面の種類。岸壁の上はコンクリート、堤は石積みで、どちらも岩。ほかは null
export const harborKind = ({ quays, mole }, x, z) => quays.some(q => !far(q, x, z)) || far(mole, x, z) < 8 ? 2 : null
