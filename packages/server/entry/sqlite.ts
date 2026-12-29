// みんなで遊ぶ世界の置き場。1つの SQLite のファイル。
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Shelf } from '#server/keep.ts'

export function sqliteShelf(path: string): Shelf {
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  // 同じ世界を2つのサーバーで動かさない
  db.exec('PRAGMA locking_mode = EXCLUSIVE; CREATE TABLE IF NOT EXISTS rows (name TEXT PRIMARY KEY, text TEXT NOT NULL) WITHOUT ROWID; BEGIN EXCLUSIVE; COMMIT')
  const put = db.prepare('INSERT OR REPLACE INTO rows VALUES (?, ?)'), drop = db.prepare('DELETE FROM rows WHERE name = ?')
  return {
    async read() { return new Map(db.prepare('SELECT name, text FROM rows').all().map(r => [String(r.name), String(r.text)])) },
    async write(all, gone) {
      db.exec('BEGIN')
      try {
        for (const [name, text] of all) put.run(name, text)
        for (const name of gone) drop.run(name)
        db.exec('COMMIT')
      } catch (e) { db.exec('ROLLBACK'); throw e }
    },
  }
}
