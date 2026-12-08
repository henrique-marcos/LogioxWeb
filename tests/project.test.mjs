// TESTES: o projeto está completo para arrancar com `npm run dev`
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const exists = (p) => fs.existsSync(path.join(root, p))

test('ficheiros da raiz necessários ao Vite existem', () => {
  for (const f of ['index.html', 'vite.config.js', 'package.json', '.env.example',
    'src/main.js', 'src/App.vue', 'src/style.css', 'src/router/index.js', 'public/games/versions.json'])
    assert.ok(exists(f), `falta ${f}`)
})

test('index.html: tem #app e carrega /src/main.js (que existe)', () => {
  const html = read('index.html')
  assert.match(html, /<div id="app"><\/div>/)
  const m = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)
  assert.ok(m, 'sem <script type="module">')
  assert.ok(exists(m[1].replace(/^\//, '')), `${m[1]} não existe`)
})

test('vite.config.js: sintaxe válida, usa o plugin Vue e este está nas dependências', () => {
  const r = spawnSync('node', ['--check', path.join(root, 'vite.config.js')], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  const cfg = read('vite.config.js')
  assert.match(cfg, /from '@vitejs\/plugin-vue'/)
  assert.match(cfg, /plugins:\s*\[\s*vue\(\)/)
  const pkg = JSON.parse(read('package.json'))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  for (const d of ['vue', 'vuetify', 'vue-router', '@supabase/supabase-js', '@vitejs/plugin-vue', 'vite', '@mdi/font'])
    assert.ok(deps[d], `package.json sem ${d}`)
  assert.equal(pkg.scripts.dev, 'vite')
})

test('todos os imports de pacotes usados no src/ estão no package.json', () => {
  const pkg = JSON.parse(read('package.json'))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  const walk = (d, o = []) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p) } return o }
  const used = new Set()
  for (const f of walk(path.join(root, 'src')).filter((f) => /\.(js|vue)$/.test(f))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\s+)['"]([^.'"][^'"]*)['"]/g)) {
      const name = m[1].startsWith('@') ? m[1].split('/').slice(0, 2).join('/') : m[1].split('/')[0]
      used.add(name)
    }
  }
  assert.ok(used.size >= 5)
  for (const u of used) assert.ok(deps[u], `src/ importa "${u}" mas não está no package.json`)
})
