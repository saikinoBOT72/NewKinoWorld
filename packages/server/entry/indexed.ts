// 1人用の世界の置き場。ブラウザの中の IndexedDB。別のタブが開いたら、前のタブはもう書けない。
import type { Shelf } from '#server/keep.ts'

const TABLE = 'rows', OWNER = 'owner'
export class Taken extends Error {}

const answer = <T>(r: IDBRequest<T>) => new Promise<T>((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error) })

export async function indexedShelf(): Promise<Shelf> {
  const ask = indexedDB.open('world', 1)
  ask.onupgradeneeded = () => { ask.result.createObjectStore(TABLE) }
  const db = await answer(ask), me = `${performance.timeOrigin} ${Math.random()}`
  // 全部書けたら終わる
  const change = (run: (table: IDBObjectStore) => void) => new Promise<void>((done, fail) => {
    const t = db.transaction(TABLE, 'readwrite')
    let why: unknown
    t.oncomplete = () => done()
    t.onabort = () => fail(why ?? t.error)
    const table = t.objectStore(TABLE), owner = table.get(OWNER)
    owner.onsuccess = () => { try { if (owner.result !== me) throw new Taken('別のタブで開いた'); run(table) } catch (e) { why = e; t.abort() } }
  })
  return {
    async read() {
      const table = db.transaction(TABLE, 'readwrite').objectStore(TABLE)
      table.put(me, OWNER)
      const [names, texts] = await Promise.all([answer(table.getAllKeys()), answer(table.getAll())]), rows = new Map(names.map((name, n) => [String(name), String(texts[n])]))
      rows.delete(OWNER)
      return rows
    },
    write: (put, drop) => change(table => { for (const [name, text] of put) table.put(text, name); for (const name of drop) table.delete(name) }),
  }
}
