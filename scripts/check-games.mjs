// Verifica se cada versão listada em public/games/versions.json tem os ficheiros do build.
// Uso: npm run check:games   (ou: node scripts/check-games.mjs [pasta-do-projeto])
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(process.argv[2] || process.cwd())
const gamesDir = path.join(root, 'public', 'games')
const problems = []

let manifest
try {
  manifest = JSON.parse(fs.readFileSync(path.join(gamesDir, 'versions.json'), 'utf8'))
} catch (e) {
  console.error('Erro a ler public/games/versions.json:', e.message)
  process.exit(1)
}

const versions = Array.isArray(manifest.versions) ? manifest.versions : []
if (!versions.length) problems.push('versions.json não tem versões')
if (!versions.some((v) => v.id === manifest.latest)) problems.push(`"latest" (${manifest.latest}) não está em versions`)

for (const v of versions) {
  if (!/^[A-Za-z0-9._-]{1,30}$/.test(String(v.id))) { problems.push(`id inválido: ${v.id}`); continue }
  const name = v.buildName || 'LogioxWeb'
  for (const f of ['loader.js', 'framework.js', 'data', 'wasm']) {
    const p = path.join(gamesDir, v.id, 'Build', `${name}.${f}`)
    if (!fs.existsSync(p)) problems.push(`versão ${v.id}: falta ${path.relative(root, p)}`)
  }
}

if (problems.length) {
  console.error('PROBLEMAS:\n - ' + problems.join('\n - '))
  process.exit(1)
}
console.log(`OK: ${versions.length} versão(ões), mais recente = ${manifest.latest}`)
