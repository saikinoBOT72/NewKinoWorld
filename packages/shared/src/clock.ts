// 時計の差しかえ口。shared と server は本物の時計を直接使わない (試験で時間を好きに進めるため)。単位はミリ秒。
export interface Clock {
  now(): number
  later(run: () => void, wait: number): void
}
