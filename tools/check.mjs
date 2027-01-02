// 自動の検査。置き場の境目、型、試験、組み立て。save.mjs が保存の前に必ず通す。
import { spawn } from 'node:child_process'
import { globSync, readFileSync } from 'node:fs'

// 読みこんでよい物。shared は誰にも頼らず、画面はサーバーの中を見ない
const MAY = {
  'packages/shared/src': /^(\.\/|#shared\/|#(content|assets)\/)/,
  'packages/server/src': /^(\.\/|#server\/|#shared\/|#(content|assets)\/)/,
  'packages/client/src': /^(\.\/|#shared\/|#(content|assets)\/|three($|\/))/,
}
for (const dir in MAY) MAY[dir] = new RegExp(`${MAY[dir].source}|^#cheat/`)      // チート
const bad = []
for (const [dir, may] of Object.entries(MAY))
  for (const f of globSync(`${dir}/**/*.ts`))
    for (const [, from] of readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g))
      if (!may.test(from)) bad.push(`${f}: ${from} は読みこめない (tools/check.mjs の MAY)`)

// 速さを測る試験。ほかと同時に動かすと、混みぐあいで遅く出るので、最後に1つずつ
const all = globSync('packages/**/*.test.ts'), TIMED = all.filter(f => readFileSync(f, 'utf8').includes('performance.now()')), quick = all.filter(f => !TIMED.includes(f))
const run = (name, ...args) => new Promise(done => {
  const p = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  p.stdout.on('data', d => out += d)
  p.stderr.on('data', d => out += d)
  p.on('close', code => { if (code) bad.push(`${name}:\n${out.trim()}`); done(out) })
})
const tsc = p => run(`型 ${p}`, 'node_modules/typescript/bin/tsc', '-p', p)
const [tests] = await Promise.all([
  run('試験', '--test', '--test-reporter=spec', ...quick),
  tsc('packages/shared'), tsc('packages/server'), tsc('packages/client'), tsc('packages/tsconfig.node.json'),
  run('組み立て', 'node_modules/vite/bin/vite.js', 'build', 'packages/client', '--logLevel', 'warn'),
])
const timed = await run('速さの試験', '--test', '--test-concurrency=1', '--test-reporter=spec', ...TIMED), count = [tests, timed].reduce((n, t) => n + Number(t.match(/pass (\d+)/)?.[1]), 0)
if (bad.length) {
  console.error('× ' + bad.join('\n× '))
  process.exit(1)
}
console.log(`○ 型、試験 ${count}つ、組み立て。${timed.match(/1回の計算.*/)?.[0] ?? ''} ${timed.match(/町の計算.*/)?.[0] ?? ''}`)
