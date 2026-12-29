// 重さを測るページ (index.html) と、島を見て回るページ (island.html) の組み立て。.glb を配れない置き場でも動くよう、使うモデルだけを pack.json 1つにつめる。
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { buildScene } from './scene.js'

const pack = {
  name: 'pack',
  generateBundle() {
    const names = [...new Set(buildScene().items.map(i => i.name))].filter(n => !n.startsWith('person_'))
    const island = JSON.parse(readFileSync('assets/island.json', 'utf8'))
    const { palette, models } = JSON.parse(readFileSync('assets/models.json', 'utf8'))
    const list = names => Object.fromEntries(names.map(n => [n, { error: models[n].error, glb: readFileSync(`assets/models/${n}.glb`, 'base64') }]))
    const file = (fileName, source) => this.emitFile({ type: 'asset', fileName, source })
    file('pack.json', JSON.stringify({ palette, models: list(names) }))
    file('island_pack.json', JSON.stringify({ palette, models: list([...new Set(Object.values(island.places).map(p => p.model).filter(Boolean))]) }))
    file('island.json', JSON.stringify(island))
    file('island.bin', readFileSync('assets/island.bin'))
    file('palette.png', readFileSync('assets/palette.png'))
  },
}
export default defineConfig({ base: './', publicDir: false, plugins: [pack], build: { outDir: '../out/lab', emptyOutDir: true, rollupOptions: { input: ['lab/index.html', 'lab/island.html'] }, chunkSizeWarningLimit: 1000 }, preview: { host: true, port: 4173 } })
