// TESTES: versões do jogo (gameVersions.js, versions.json, check-games.mjs, migração 003)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolveVersion, buildConfig } from '../src/lib/gameVersions.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const manifest = { latest: '1.1', versions: [{ id: '1.0' }, { id: '1.1' }, { id: '2.0-beta', buildName: 'Logiox2' }] }

test('resolveVersion: pedida > latest > última; ignora ids maliciosos', () => {
  assert.equal(resolveVersion(manifest, '').id, '1.1')
  assert.equal(resolveVersion(manifest, '1.0').id, '1.0')
  assert.equal(resolveVersion(manifest, 'nao-existe').id, '1.1')
  assert.equal(resolveVersion({ versions: [{ id: '1.0' }, { id: '1.2' }] }, '').id, '1.2')
  assert.equal(resolveVersion(manifest, '../../etc/passwd').id, '1.1')
  assert.equal(resolveVersion({ latest: '../x', versions: [{ id: '../x' }, { id: '1.0' }] }, '').id, '1.0')
  assert.throws(() => resolveVersion({ versions: [] }, ''))
  assert.throws(() => resolveVersion(null, ''))
})

test('buildConfig: URLs por versão e buildName opcional', () => {
  const a = buildConfig({ id: '1.0' })
  assert.equal(a.loaderUrl, '/games/1.0/Build/LogioxWeb.loader.js')
  assert.equal(a.config.dataUrl, '/games/1.0/Build/LogioxWeb.data')
  assert.equal(a.config.frameworkUrl, '/games/1.0/Build/LogioxWeb.framework.js')
  assert.equal(a.config.codeUrl, '/games/1.0/Build/LogioxWeb.wasm')
  assert.equal(a.config.streamingAssetsUrl, '/games/1.0/StreamingAssets')
  assert.equal(a.config.productVersion, '1.0')
  assert.equal(buildConfig({ id: '2.0-beta', buildName: 'Logiox2' }).loaderUrl, '/games/2.0-beta/Build/Logiox2.loader.js')
  assert.throws(() => buildConfig({ id: '../hack' }))
})

test('versions.json do pacote é válido e "latest" existe na lista', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'public/games/versions.json'), 'utf8'))
  assert.ok(m.versions.some((v) => v.id === m.latest))
  assert.doesNotThrow(() => resolveVersion(m, ''))
})

test('UnityGame usa versões (sem /Build fixo) e regista game_version; utentes não escolhem versão', () => {
  const code = fs.readFileSync(path.join(root, 'src/components/UnityGame.vue'), 'utf8')
  assert.doesNotMatch(code, /['"`]\/Build/)
  assert.match(code, /resolveVersion\(manifest, requested\)/)
  assert.match(code, /role === 'utente' \? ''/)
  assert.match(code, /game_version = currentVersion\.id/)
  const sql = fs.readFileSync(path.join(root, 'supabase/migrations/003_game_version.sql'), 'utf8')
  assert.match(sql, /add column if not exists game_version/)
})

test('check-games.mjs: aceita pasta completa e falha quando falta um ficheiro', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logiox-games-'))
  const games = path.join(tmp, 'public/games')
  fs.mkdirSync(path.join(games, '1.0/Build'), { recursive: true })
  fs.mkdirSync(path.join(games, '1.1/Build'), { recursive: true })
  fs.writeFileSync(path.join(games, 'versions.json'), JSON.stringify({ latest: '1.1', versions: [{ id: '1.0' }, { id: '1.1' }] }))
  for (const v of ['1.0', '1.1'])
    for (const f of ['loader.js', 'framework.js', 'data', 'wasm'])
      fs.writeFileSync(path.join(games, v, 'Build', `LogioxWeb.${f}`), 'x')
  const run = () => spawnSync('node', [path.join(root, 'scripts/check-games.mjs'), tmp], { encoding: 'utf8' })

  const ok = run()
  assert.equal(ok.status, 0, ok.stderr)
  assert.match(ok.stdout, /2 versão/)

  fs.rmSync(path.join(games, '1.1/Build/LogioxWeb.wasm'))
  const bad = run()
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /1\.1: falta .*LogioxWeb\.wasm/)

  fs.writeFileSync(path.join(games, 'versions.json'), JSON.stringify({ latest: '9.9', versions: [{ id: '1.0' }] }))
  const badLatest = run()
  assert.equal(badLatest.status, 1)
  assert.match(badLatest.stderr, /latest/)
})
