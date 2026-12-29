// つなぎ方を選ぶ。alone は裏側のサーバー (1人用)、online はこのページを配ったサーバー。?lag=遅れ,取りこぼし%,ばらつき。
import type { Clock } from '#shared/clock.ts'
import { DEV_LAG, lagged, parseLag } from '#shared/lag.ts'
import type { Link } from '#shared/link.ts'

export type Mode = 'alone' | 'online'

function workerLink(): Link {
  const worker = new Worker(new URL('../../server/entry/worker.ts', import.meta.url), { type: 'module' })
  const link: Link = { send: data => worker.postMessage(data), close: () => { worker.terminate(); link.onClose() }, onData() {}, onClose() {} }
  worker.onmessage = (e: MessageEvent<Uint8Array | null>) => e.data ? link.onData(e.data) : link.onClose()
  worker.onerror = () => link.onClose()
  return link
}

function socketLink(url: string): Link {
  const socket = new WebSocket(url), early: Uint8Array[] = []
  socket.binaryType = 'arraybuffer'
  const link: Link = {
    send(data) {
      if (socket.readyState === WebSocket.CONNECTING) early.push(data)
      else if (socket.readyState === WebSocket.OPEN) socket.send(data as Uint8Array<ArrayBuffer>)
    },
    close: () => socket.close(),
    onData() {},
    onClose() {},
  }
  socket.onopen = () => early.forEach(data => link.send(data))
  socket.onmessage = e => link.onData(new Uint8Array(e.data as ArrayBuffer))
  socket.onclose = () => link.onClose()
  return link
}

export function connect(mode: Mode, query: URLSearchParams, clock: Clock, dev: boolean): Link {
  const link = mode === 'online' ? socketLink(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`) : workerLink()
  const text = query.get('lag'), lag = text === null ? (dev ? DEV_LAG : null) : parseLag(text)
  return lag ? lagged(link, lag, clock) : link
}
