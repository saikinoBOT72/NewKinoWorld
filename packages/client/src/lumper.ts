// 家の塊を作る裏側 (Web Worker)。始めに、近めと遠くの全部の形が、そのあと、家ごとに番号と部品の並びが届く。
import { lump, type Form } from './lump.ts'

export type Ask = { forms: Form[][] } | { id: number; level: number; rows: Float32Array }
export type Made = { id: number; form: Form }

let forms: Form[][] = []
addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  if ('forms' in data) { forms = data.forms; return }
  const made: Made = { id: data.id, form: lump(forms[data.level]!, data.rows, data.level) }, { pos, normal, uv, index } = made.form
  postMessage(made, { transfer: [pos, normal, uv, index as Uint32Array].map(a => a.buffer as ArrayBuffer) })
})
