// 5つの世界の色見本を1枚にまとめる。上半分が色、下半分が光る色。
import { PNG } from 'pngjs'

export const WIDTH = 2048, HEIGHT = 512, STRENGTH = 1.6
const ROW = 40, PAD = 4, SRC = 32

export class Palette {
  png = new PNG({ width: WIDTH, height: HEIGHT })
  colors = []      // 世界ごとの、元の画像

  constructor() {
    for (let i = 3; i < this.png.data.length; i += 4) this.png.data[i] = 255
  }

  // row = 世界の番号。まわりの色がにじまないよう、上下の端を4画素のばす
  add(row, color, glow) {
    this.colors[row] = color
    for (const [bytes, half] of [[color, 0], [glow, HEIGHT / 2]]) {
      const src = PNG.sync.read(Buffer.from(bytes))
      if (src.height !== SRC || src.width > WIDTH) throw new Error(`色見本の大きさが違う: ${src.width}×${src.height}`)
      for (let y = 0; y < ROW; y++) for (let x = 0; x < src.width; x++) {
        const from = (Math.min(SRC - 1, Math.max(0, y - PAD)) * src.width + x) * 4
        src.data.copy(this.png.data, ((half + row * ROW + y) * WIDTH + x) * 4, from, from + 3)
      }
    }
  }

  // 元の貼り付け位置 → まとめた画像の位置
  static move(uv, row, width) {
    const out = new Float32Array(uv.length)
    for (let i = 0; i < uv.length; i += 2) {
      out[i] = uv[i] * width / WIDTH
      out[i + 1] = (row * ROW + PAD + uv[i + 1] * SRC) / HEIGHT
    }
    return out
  }

  // まとめた画像の位置 → 色 (0〜1)
  rgb = ([u, v]) => {
    const i = (Math.floor(v * HEIGHT) * WIDTH + Math.floor(u * WIDTH)) * 4
    return [0, 1, 2].map(k => this.png.data[i + k] / 255)
  }

  static widthOf(bytes) { return PNG.sync.read(Buffer.from(bytes)).width }
  bytes() { return PNG.sync.write(this.png, { colorType: 2, deflateLevel: 9 }) }
}
