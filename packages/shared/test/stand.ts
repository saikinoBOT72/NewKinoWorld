// 試験で、木や岩のそばに立つ所をさがす。
import body from '#content/body.json' with { type: 'json' }
import { reached, type Grove, type Node } from '#shared/gather.ts'
import { eyeOf } from '#shared/loose.ts'
import { newBody } from '#shared/move.ts'

// 物のそばに立ち、そちらを向く。届く所が無ければ null
export function standBy(n: Node, place: Grove) {
  const t = n.stages[0]!, box = t.boxes[0]!, x = (box.low[0] + box.high[0]) / 2, z = (box.low[2] + box.high[2]) / 2
  for (let k = 0; k < 8; k++) for (const far of [1.3, 1.7]) {
    const a = k * Math.PI / 4, b = newBody(x + Math.sin(a) * far, z + Math.cos(a) * far, place)
    if (Math.abs(b.y - place.height(b.x, b.z)) > .3 || place.boxes.near(b.x, b.z, .4, b.y + .31, b.y + body.stand.height).length) continue
    const me = { ...b, yaw: a, pitch: n.kind.by === 'wood' ? -.2 : -.8 }
    if (reached(eyeOf(me), me, place)?.node === n) return me
  }
  return null
}
