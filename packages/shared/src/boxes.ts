// 当たり判定の箱 (建物、岩、木)。どれもマスにそろった向き。まわりの箱を、体の筒の太さで探す。
export interface Box { low: [number, number, number]; high: [number, number, number] }

const CELL = 3, TOUCH = .005      // 探す升目の広さ、触れただけでは当たりにしない幅
const key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768

export class Boxes {
  #map = new Map<number, Box[]>()

  add(b: Box) {
    for (let i = Math.floor(b.low[0] / CELL); i <= b.high[0] / CELL; i++) for (let j = Math.floor(b.low[2] / CELL); j <= b.high[2] / CELL; j++) {
      const list = this.#map.get(key(i, j))
      if (list) list.push(b); else this.#map.set(key(i, j), [b])
    }
  }

  // 筒 (真ん中 x z、半径 r、高さ low〜high) に重なる箱
  near(x: number, z: number, r: number, low: number, high: number) {
    const found: Box[] = []
    if (!this.#map.size) return found
    for (let i = Math.floor((x - r) / CELL); i <= (x + r) / CELL; i++) for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++)
      for (const b of this.#map.get(key(i, j)) ?? []) {
        if (b.high[1] <= low + .001 || b.low[1] >= high - .001) continue
        const dx = x - Math.max(b.low[0], Math.min(b.high[0], x)), dz = z - Math.max(b.low[2], Math.min(b.high[2], z))
        if (dx * dx + dz * dz < (r - TOUCH) ** 2) found.push(b)
      }
    return found
  }

  // 高さ top までに足をのせられる、いちばん高い面
  floor(x: number, z: number, r: number, top: number) {
    let y = -Infinity
    for (const b of this.near(x, z, r, -Infinity, Infinity)) if (b.high[1] <= top + .001) y = Math.max(y, b.high[1])
    return y
  }
}
