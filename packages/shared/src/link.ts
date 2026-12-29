// 通信の差しかえ口。WebSocket、Web Worker、試験用のどれも、この形にそろえる。
import type { Clock } from './clock.ts'

export interface Link {
  send(data: Uint8Array): void
  close(): void
  onData: (data: Uint8Array) => void
  onClose: () => void
}

// 先頭の1バイトが128以上なら「最新だけでよい」。取りこぼしても、順番が変わってもよい。
export const isFresh = (data: Uint8Array) => data[0]! >= 128

// 同じプログラムの中でつながった2つの端
export function linkPair(clock: Clock): [Link, Link] {
  let open = true
  const end = (other: () => Link): Link => ({
    send(data) { if (open) clock.later(() => other().onData(data), 0) },
    close() {
      if (!open) return
      open = false
      clock.later(() => { a.onClose(); b.onClose() }, 0)
    },
    onData() {},
    onClose() {},
  })
  const a: Link = end(() => b), b: Link = end(() => a)
  return [a, b]
}
