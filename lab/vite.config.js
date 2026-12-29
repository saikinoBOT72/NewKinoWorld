// 重さを測るページ (index.html) と、島を見て回るページ (island.html) の組み立て。.glb を配れない置き場でも動くよう、使うモデルだけを pack.json (見本の家は homes.json) につめる。
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { home, PLANS } from './home.js'
import { buildScene } from './scene.js'

const pack = {
  name: 'pack',
  generateBundle() {
    const { palette, models } = JSON.parse(readFileSync('assets/models.json', 'utf8'))
    // 一覧に無い物は、コードで作る形
    const list = items => Object.fromEntries([...new Set(items.map(i => i.name))].filter(n => models[n]).map(n => [n, { error: models[n].error, hit: models[n].hit, glb: readFileSync(`assets/models/${n}.glb`, 'base64') }]))
    const file = (fileName, source) => this.emitFile({ type: 'asset', fileName, source })
    file('pack.json', JSON.stringify({ palette, models: list(buildScene().items) }))
    file('homes.json', JSON.stringify({ palette, models: list(PLANS.flatMap(p => home(p, [0, 0], 0, () => 0).items)) }))
    file('island.json', readFileSync('assets/island.json'))
    file('island.bin', readFileSync('assets/island.bin'))
    file('palette.png', readFileSync('assets/palette.png'))
  },
}
export default defineConfig({ base: './', publicDir: false, plugins: [pack], build: { outDir: '../out/lab', emptyOutDir: true, rollupOptions: { input: ['lab/index.html', 'lab/island.html'] }, chunkSizeWarningLimit: 1000 }, preview: { host: true, port: 4173 } })
