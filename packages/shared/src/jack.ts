// 石油のくみ上げ機の、腕の動き。おもりが1回りすると、つなぎ棒が腕の後ろを押し引きし、首が上下する。横から見た面で、右が後ろ、上が上。
export type Dot = readonly [number, number]
const THROW = .72, START = -14 * Math.PI / 180      // おもりの軸から、つなぎ棒の付く所までの長さ (m) と、モデルの始めの向き

const way = (a: Dot, b: Dot) => Math.atan2(b[1] - a[1], b[0] - a[0]), long = (a: Dot, b: Dot) => Math.hypot(b[0] - a[0], b[1] - a[1])
const from = (a: Dot, r: number, t: number): Dot => [a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)]

// axle = おもりの軸、pivot = 腕の支え、tail = 腕の後ろの端、head = 首の綱の下がる所までの長さ、turn = おもりの回った向き。腕とつなぎ棒の傾き、端の場所、綱の上がる高さを返す
export function swing(axle: Dot, pivot: Dot, tail: Dot, head: number, turn: number) {
  const rest = from(axle, THROW, START), pin = from(axle, THROW, START + turn), rod = long(rest, tail), arm = long(pivot, tail), gap = long(pivot, pin)
  const now = way(pivot, pin) + Math.acos((arm * arm + gap * gap - rod * rod) / (2 * arm * gap)), end = from(pivot, arm, now), beam = now - way(pivot, tail)
  return { beam, end, pin, link: way(end, pin) - way(tail, rest), lift: -head * beam }
}
