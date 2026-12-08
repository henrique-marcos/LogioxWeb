// TESTES estáticos: sintaxe, imports, rotas, tags dos templates e segurança
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    f.isDirectory() ? walk(p, out) : out.push(p)
  }
  return out
}
const files = walk(src)
const vueFiles = files.filter((f) => f.endsWith('.vue'))
const jsFiles = files.filter((f) => f.endsWith('.js'))
const read = (f) => fs.readFileSync(f, 'utf8')

function scriptOf(code) {
  const m = code.match(/<script[^>]*>([\s\S]*?)<\/script>/)
  return m ? m[1] : ''
}

test('sintaxe: todos os .js e os <script> dos .vue compilam', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'logiox-'))
  let n = 0
  for (const f of jsFiles) {
    const r = spawnSync('node', ['--check', f], { encoding: 'utf8' })
    assert.equal(r.status, 0, `${f}\n${r.stderr}`)
    n++
  }
  for (const f of vueFiles) {
    const tmpFile = path.join(tmp, path.basename(f) + '.mjs')
    fs.writeFileSync(tmpFile, scriptOf(read(f)))
    const r = spawnSync('node', ['--check', tmpFile], { encoding: 'utf8' })
    assert.equal(r.status, 0, `${f}\n${r.stderr}`)
    n++
  }
  assert.ok(n >= 15, `só ${n} ficheiros verificados`)
})

test('sintaxe: Edge Function TypeScript', () => {
  const f = path.join(root, 'supabase/functions/manage-users/index.ts')
  const r = spawnSync('node', ['--experimental-strip-types', '--check', f], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
})

test('imports relativos resolvem para ficheiros reais', () => {
  const re = /(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g
  for (const f of [...jsFiles, ...vueFiles]) {
    const code = f.endsWith('.vue') ? scriptOf(read(f)) : read(f)
    for (const m of code.matchAll(re)) {
      const target = path.resolve(path.dirname(f), m[1])
      const candidates = [target, target + '.js', target + '.vue', path.join(target, 'index.js')]
      assert.ok(candidates.some((c) => fs.existsSync(c) && fs.statSync(c).isFile()),
        `${path.relative(root, f)} importa ${m[1]} que não existe`)
    }
  }
})

test('router: cada rota aponta para uma vista existente e tem guardas', () => {
  const code = read(path.join(src, 'router/index.js'))
  const views = [...code.matchAll(/import\('\.\.\/(views\/[^']+)'\)/g)].map((m) => m[1])
  assert.ok(views.length >= 6)
  for (const v of views) assert.ok(fs.existsSync(path.join(src, v)), v)
  assert.match(code, /beforeEach/)
  for (const role of ['admin', 'institution', 'utente']) assert.match(code, new RegExp(`'${role}'`))
})

test('templates: tags HTML/Vuetify equilibradas em todos os .vue', () => {
  const voids = new Set(['input', 'br', 'img', 'hr'])
  for (const f of vueFiles) {
    const code = read(f)
    const start = code.indexOf('<template>')
    const end = code.lastIndexOf('</template>')
    assert.ok(start >= 0 && end > start, `${f}: sem <template>`)
    const tpl = code.slice(start + '<template>'.length, end)
    const stack = []
    for (const m of tpl.matchAll(/<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) {
      const [, closing, name, , selfClose] = m
      if (selfClose || voids.has(name)) continue
      if (closing) {
        const top = stack.pop()
        assert.equal(top, name, `${path.basename(f)}: </${name}> não fecha <${top}>`)
      } else stack.push(name)
    }
    assert.deepEqual(stack, [], `${path.basename(f)}: tags por fechar: ${stack.join(',')}`)
  }
})

test('segurança frontend: sem service_role, sem credenciais fixas, sem innerHTML', () => {
  for (const f of [...jsFiles, ...vueFiles]) {
    const code = read(f)
    const rel = path.relative(root, f)
    assert.doesNotMatch(code, /service_role/i, `${rel} menciona service_role`)
    assert.doesNotMatch(code, /logiox123/, `${rel} tem palavra-passe fixa`)
    assert.doesNotMatch(code, /v-html|innerHTML/, `${rel} usa HTML não escapado`)
  }
  assert.ok(!fs.existsSync(path.join(root, '.env')), '.env não deve ir no pacote')
})

test('Edge Function: valida identidade, papéis e nunca confia na instituição do body', () => {
  const code = read(path.join(root, 'supabase/functions/manage-users/index.ts'))
  assert.match(code, /auth\.getUser\(token\)/)
  assert.match(code, /caller\.role !== 'admin'/)
  assert.match(code, /caller\.role !== 'institution'/)
  assert.match(code, /institution_id: caller\.institution_id/)
  assert.doesNotMatch(code, /body\.institution_id/)
  assert.match(code, /deleteUser\(/) // rollback
})

test('SQL: RLS em todas as tabelas, sem acesso anon, funções definer protegidas', () => {
  const sql = read(path.join(root, 'supabase/migrations/001_schema.sql'))
  const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1])
  assert.deepEqual(tables.sort(), ['game_sessions', 'institutions', 'profiles', 'utentes'])
  for (const t of tables) {
    assert.match(sql, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `RLS em ${t}`)
    assert.match(sql, new RegExp(`on public\\.${t}\\b[\\s\\S]*?for select`), `policy select em ${t}`)
  }
  assert.match(sql, /revoke all on all tables in schema public from anon, authenticated/)
  assert.doesNotMatch(sql, /grant [^;]*\bto\b[^;]*\banon\b/i)
  // nenhuma escrita direta em profiles/institutions pelo cliente
  assert.doesNotMatch(sql, /grant [^;]*(insert|update|delete)[^;]* on public\.(profiles|institutions)/i)
  assert.doesNotMatch(sql, /grant [^;]*(update|delete)[^;]* on public\.game_sessions/i)
  // todas as funções security definer fixam o search_path
  const defs = sql.split(/create or replace function /).slice(1)
  for (const d of defs) {
    const head = d.split(/\bas \$\$/)[0]
    if (/security definer/i.test(head)) assert.match(head, /set search_path = ''/, head.slice(0, 60))
  }
  assert.match(sql, /private\.set_session_owner/)
  assert.ok((sql.match(/\$\$/g) || []).length % 2 === 0, '$$ desemparelhado')
  const open = (sql.match(/\(/g) || []).length
  const close = (sql.match(/\)/g) || []).length
  assert.equal(open, close, 'parênteses desequilibrados')
  // palavras reservadas como nome de função
  assert.doesNotMatch(sql, /function private\.current_role/)
})

test('SQL <-> frontend: as RPCs e colunas usadas existem no esquema', () => {
  const sql = read(path.join(root, 'supabase/migrations/001_schema.sql'))
  const used = new Set()
  for (const f of vueFiles) for (const m of read(f).matchAll(/rpc\('(\w+)'/g)) used.add(m[1])
  assert.deepEqual([...used].sort(), ['institution_overview', 'institution_utentes', 'utente_report'])
  for (const r of used) assert.match(sql, new RegExp(`function public\\.${r}\\(`))
  assert.match(sql, /login_user_id uuid/)
  const admin = read(path.join(src, 'views/admin/InstitutionsView.vue'))
  for (const col of ['login_user_id', 'login_username', 'utentes_count', 'last_activity', 'contact_email']) {
    assert.match(admin, new RegExp(col)); assert.match(sql, new RegExp(col))
  }
  const rep = read(path.join(src, 'views/ReportView.vue'))
  for (const k of ['avg_score', 'prev_avg_score', 'accuracy', 'prev_accuracy', 'best_score', 'active_days', 'period_days']) {
    assert.match(rep, new RegExp(k)); assert.match(sql, new RegExp(k))
  }
})

test('SQL: service_role mantém acesso às tabelas (Edge Function) e anon continua sem nada', () => {
  const sql = read(path.join(root, 'supabase/migrations/001_schema.sql'))
  assert.match(sql, /grant all on all tables in schema public to service_role/)
  assert.match(sql, /revoke all on all tables in schema public from anon, authenticated/)
  // o grant à service_role vem depois do revoke e antes de qualquer grant a authenticated
  const iRevoke = sql.indexOf('revoke all on all tables in schema public')
  const iGrantSvc = sql.indexOf('grant all on all tables in schema public to service_role')
  const iGrantAuth = sql.indexOf('grant select         on public.profiles')
  assert.ok(iRevoke < iGrantSvc && iGrantSvc < iGrantAuth)
  assert.doesNotMatch(sql, /grant [^;]*\bto\b[^;]*\banon\b/i)
})
