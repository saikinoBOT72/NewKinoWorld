// 送る物を小さく詰める、読む。足りないデータを読むと RangeError になる。
export class Writer {
  #view = new DataView(new ArrayBuffer(64))
  #at = 0
  #room(size: number) {
    const at = this.#at
    this.#at += size
    if (this.#at > this.#view.byteLength) {
      const old = new Uint8Array(this.#view.buffer), next = new Uint8Array(Math.max(this.#at, old.length * 2))
      next.set(old)
      this.#view = new DataView(next.buffer)
    }
    return at
  }
  u8(v: number) { const at = this.#room(1); this.#view.setUint8(at, v); return this }
  i8(v: number) { const at = this.#room(1); this.#view.setInt8(at, v); return this }
  u16(v: number) { const at = this.#room(2); this.#view.setUint16(at, v, true); return this }
  i16(v: number) { const at = this.#room(2); this.#view.setInt16(at, v, true); return this }
  u32(v: number) { const at = this.#room(4); this.#view.setUint32(at, v, true); return this }
  f32(v: number) { const at = this.#room(4); this.#view.setFloat32(at, v, true); return this }
  done() { return new Uint8Array(this.#view.buffer as ArrayBuffer).slice(0, this.#at) }
}

export class Reader {
  #view: DataView
  #at = 0
  constructor(data: Uint8Array) { this.#view = new DataView(data.buffer, data.byteOffset, data.byteLength) }
  #next(size: number) { const at = this.#at; this.#at += size; return at }
  u8() { return this.#view.getUint8(this.#next(1)) }
  i8() { return this.#view.getInt8(this.#next(1)) }
  u16() { return this.#view.getUint16(this.#next(2), true) }
  i16() { return this.#view.getInt16(this.#next(2), true) }
  u32() { return this.#view.getUint32(this.#next(4), true) }
  f32() { return this.#view.getFloat32(this.#next(4), true) }
}
