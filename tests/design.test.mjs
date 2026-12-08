// TESTES: design (CSS seguro com o Vuetify, contraste, assets, privacidade, avatares)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initials, avatarColor, AVATAR_COLORS } from '../src/lib/format.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const css = read('src/style.css')

test('CSS: sem resets globais que partem o Vuetify (o bug da página desformatada)', () => {
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '')
  // nenhum seletor universal (* ou *::before...) nem regras de margin/padding em html/body/#app
  assert.doesNotMatch(semComentarios, /(^|[},])\s*\*\s*(?:[,{:]|::)/, 'seletor universal "*" no início de uma regra')
  const reset = semComentarios.match(/(?:^|\})\s*(?:html|body|#app)[^{}]*\{[^}]*\}/g) || []
  for (const rule of reset) {
    // permitido apenas: body { margin: 0 }
    const semMargemZero = rule.replace(/margin:\s*0\s*;/, '')
    assert.doesNotMatch(semMargemZero, /\b(margin|padding|overflow)\s*:/, `regra perigosa: ${rule.trim().slice(0, 60)}`)
    assert.doesNotMatch(rule, /\bwidth:\s*100%/, 'width:100% no html/body causa scroll horizontal com a margem do body')
  }
  assert.doesNotMatch(semComentarios, /\.v-[a-z-]+\s*[,{]/, 'não sobrepor classes internas do Vuetify')
  assert.match(css, /--lx-spectrum/)
})

function lum(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const token = (name) => css.match(new RegExp(`--lx-${name}:\\s*(#[0-9a-fA-F]{6})`))[1]

test('contraste WCAG AA (>= 4.5) nas combinações de texto principais', () => {
  const pares = [
    ['texto/superfície', token('text'), token('surface')],
    ['texto/fundo', token('text'), token('bg')],
    ['texto secundário/superfície', token('muted'), token('surface')],
    ['texto secundário/fundo', token('muted'), token('bg')],
    ['branco/botão primário', '#ffffff', token('primary')],
    ['branco/botão primário (hover)', '#ffffff', token('primary-hover')],
    ['ok', token('ok'), token('ok-bg')],
    ['aviso', token('warn'), token('warn-bg')],
    ['erro', token('bad'), token('bad-bg')],
    ['info', token('info'), token('info-bg')],
    ['desativado', token('off'), token('off-bg')],
    ['menu lateral', '#b7bacb', token('ink')],
    ['menu lateral ativo', '#ffffff', token('ink-3')],
    ['subtexto do menu', '#9aa0b6', token('ink')],
    ['primário/primário-suave', token('primary'), token('primary-soft')],
  ]
  for (const [nome, fg, bg] of pares) assert.ok(contrast(fg, bg) >= 4.5, `${nome}: ${contrast(fg, bg).toFixed(2)}`)
  for (const c of AVATAR_COLORS) assert.ok(contrast('#ffffff', c) >= 4.5, `avatar ${c}: ${contrast('#ffffff', c).toFixed(2)}`)
})

test('logo: PNG transparente 640x640 + favicon; todos os assets referenciados existem', () => {
  const png = fs.readFileSync(path.join(root, 'public/logo.png'))
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.equal(png.readUInt32BE(16), 640)
  assert.equal(png.readUInt32BE(20), 640)
  assert.equal(png[25], 6, 'logo sem canal alfa (transparência)')
  assert.equal(fs.readFileSync(path.join(root, 'public/favicon.png')).readUInt32BE(16), 128)
  const ficheiros = ['index.html', ...fs.readdirSync(path.join(root, 'src/views'), { recursive: true }).filter((f) => f.endsWith('.vue')).map((f) => 'src/views/' + f),
    ...fs.readdirSync(path.join(root, 'src/components')).map((f) => 'src/components/' + f)]
  let refs = 0
  for (const f of ficheiros) {
    for (const m of read(f).matchAll(/(?:src|href)="(\/[^"#?]+\.(?:png|svg|ico|jpg))"/g)) {
      refs++
      assert.ok(fs.existsSync(path.join(root, 'public', m[1])), `${f} referencia ${m[1]} inexistente`)
    }
  }
  assert.ok(refs >= 6, `poucas referências verificadas (${refs})`)
})

test('privacidade/tema: sem fontes ou CDNs externos; tema claro fixo; defaults do Vuetify', () => {
  for (const f of ['index.html', 'src/style.css', 'src/main.js'])
    assert.doesNotMatch(read(f), /fonts\.googleapis|fonts\.gstatic|cdn\.|unpkg|jsdelivr/i, `${f} usa recurso externo`)
  const main = read('src/main.js')
  assert.match(main, /defaultTheme:\s*'light'/)
  assert.match(main, /primary:\s*'#4F46E5'/i)
  assert.match(main, /VTextField:\s*\{[^}]*variant:\s*'outlined'/)
})

test('acessibilidade: botões só com ícone têm aria-label; imagens decorativas têm alt vazio', () => {
  const dir = path.join(root, 'src')
  const vue = fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.vue')).map((f) => path.join(dir, f))
  let icones = 0
  for (const f of vue) {
    const code = fs.readFileSync(f, 'utf8')
    for (const m of code.matchAll(/<button[^>]*class="[^"]*(?:lx-btn--icon|game-btn)[^"]*"[^>]*>/g)) {
      icones++
      assert.match(m[0], /aria-label=/, `${path.basename(f)}: botão de ícone sem aria-label`)
    }
    for (const m of code.matchAll(/<img\b[^>]*>/g)) assert.match(m[0], /\balt=/, `${path.basename(f)}: <img> sem alt`)
  }
  assert.ok(icones >= 6)
})

test('avatares: iniciais e cor estáveis', () => {
  assert.equal(initials('Maria Silva'), 'MS')
  assert.equal(initials('  joão  pedro   costa '), 'JC')
  assert.equal(initials('Ana'), 'AN')
  assert.equal(initials(''), '?')
  assert.equal(initials(null), '?')
  assert.equal(avatarColor('Maria Silva'), avatarColor('Maria Silva'))
  assert.ok(AVATAR_COLORS.includes(avatarColor('Qualquer Nome')))
  const usadas = new Set(['A', 'Bb', 'Carlos', 'Dina Lopes', 'Eva', 'Fábio Reis', 'Gil', 'Hugo'].map(avatarColor))
  assert.ok(usadas.size >= 3, 'cores pouco variadas')
})
