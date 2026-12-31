// モデルの変換。content/models.json の物を modelsouko から取り出し、assets/ に置く。
// 角の丸めは、手に持つ物 (gun_ と tool_) のほかは全部取る。modelsouko が角なしで作り直す (python と、pip install bpy pillow numpy が要る)。
//   npm run models            全部
//   npm run models -- 名前     名前の一部が合う物だけ。結果を見るだけで、一覧は書き換えない。person = 人の体と帽子 (と色見本)
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { convert } from './models/convert.mjs'
import { read } from './models/glb.mjs'
import { addColors, person } from './models/person.mjs'
import { HEIGHT, Palette, STRENGTH, WIDTH } from './models/palette.mjs'

const OUT = 'assets/models'
const list = JSON.parse(readFileSync('content/models.json', 'utf8'))
const git = (...a) => execFileSync('git', ['-C', list.from, ...a], { encoding: 'utf8' }).trim()
const PEOPLE = `${list.from}/projects/wasteland/models`, SKIN = list.worlds.length      // 人の体の置き場と、色見本の段
const held = name => /^(gun|tool)_/.test(name)
const folder = (world, name) => held(name) ? `${list.from}/projects/${world}/models` : `${list.from}/out/plain`

async function loadPalette(samples) {
  const palette = new Palette()
  for (const [row, file] of samples.entries()) {
    const { color, glow } = await read(file)
    palette.add(row, color, glow)
  }
  return palette
}

async function work() {
  const palette = await loadPalette(workerData)
  parentPort.on('message', async ({ world, name }) => {
    const row = list.worlds.indexOf(world)
    const done = await convert({ dir: folder(world, name), out: OUT, name, set: list[world][name], row, width: Palette.widthOf(palette.colors[row]), palette })
    parentPort.postMessage({ name, ...done })
  })
  parentPort.postMessage(null)
}

async function main() {
  const only = process.argv[2]
  if (git('status', '--porcelain', '--', 'projects', 'tools')) throw new Error('modelsouko に、コミットしていない変更がある')
  if (!only) rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })

  const samples = list.worlds.map(w => `${list.from}/${git('ls-files', `projects/${w}/models/*.glb`).split('\n')[0]}`)
  const jobs = list.worlds.flatMap(world => Object.keys(list[world] ?? {}).filter(n => !only || n.includes(only)).map(name => ({ world, name })))
  const plain = jobs.map(j => j.name).filter(n => !held(n))
  if (plain.length) execFileSync('python', ['tools/build.py', '--plain', ...plain], { cwd: list.from, stdio: ['ignore', 'ignore', 'inherit'] })
  const queue = [...jobs].sort((a, b) => a.name.startsWith('building') ? -1 : b.name.startsWith('building') ? 1 : 0)      // 重い物から
  const found = new Map()
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), queue.length) }, () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: samples })
    w.on('error', reject)
    w.on('message', done => {
      if (done) found.set(done.name, done)
      const next = queue.shift()
      if (next) w.postMessage(next); else w.terminate().then(resolve)
    })
  })))

  const done = jobs.map(j => found.get(j.name)), models = Object.assign({}, ...done.map(d => d.models))
  if (!only || only === 'person') {
    const palette = await loadPalette(samples)
    await addColors(palette, PEOPLE, SKIN)
    writeFileSync('assets/palette.png', palette.bytes())
    console.log(await person(PEOPLE, OUT, SKIN))
  }
  if (only) for (const [id, m] of Object.entries(models)) console.log(id, m.tris.join(' → '), JSON.stringify(m.hit)?.slice(0, 120))
  else {
    const head = { source: git('rev-parse', 'HEAD'), palette: { size: [WIDTH, HEIGHT], glow: [0, .5], strength: STRENGTH } }
    const lines = Object.entries(models).map(([id, m]) => `    ${JSON.stringify(id)}: ${JSON.stringify(m)}`)
    writeFileSync('assets/models.json', `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "models": {\n${lines.join(',\n')}\n  }\n}\n`)
  }
  const total = Object.values(models).reduce((a, m) => a.map((v, i) => v + (m.tris[i] ?? m.tris.at(-1))), [0, 0, 0, 0])
  console.log(`○ ${jobs.length}点 → ${Object.keys(models).length}個  三角形 ${total.map(v => v.toLocaleString()).join(' → ')}`)
  for (const w of done.flatMap(d => d.warn)) console.log('△ ' + w)
}

await (isMainThread ? main() : work())
