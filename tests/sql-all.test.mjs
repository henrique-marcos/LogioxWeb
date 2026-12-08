// TESTES: ficheiro único supabase/logiox_database.sql
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8')
const all = read('supabase/logiox_database.sql')

test('o ficheiro único contém integralmente 001 e 003 (nada em falta)', () => {
  assert.ok(all.includes(read('supabase/migrations/001_schema.sql').trim()))
  assert.ok(all.includes(read('supabase/migrations/003_game_version.sql').trim()))
})

test('ordem correta e sem duplicados: tipo/tabelas -> coluna game_version -> admin no fim', () => {
  const idx = (s) => all.indexOf(s)
  assert.equal(all.split('create type public.user_role').length - 1, 1)
  assert.ok(idx('create table public.game_sessions') < idx('add column if not exists game_version'))
  assert.ok(idx('alter table public.game_sessions\n  add column') < idx('insert into public.profiles'))
  assert.ok(idx('grant execute on function public.utente_report') < idx('insert into public.profiles'))
  assert.match(all.slice(idx('insert into public.profiles')), /on conflict \(id\) do nothing/)
  assert.match(all, /admin@logiox\.invalid/)
})

test('auditoria de segurança/sintaxe no ficheiro único (RLS, anon, $$, parênteses)', () => {
  for (const t of ['institutions', 'profiles', 'utentes', 'game_sessions'])
    assert.match(all, new RegExp(`alter table public\\.${t}\\s+enable row level security`))
  assert.doesNotMatch(all, /grant [^;]*\bto\b[^;]*\banon\b/i)
  assert.doesNotMatch(all, /grant [^;]*(insert|update|delete)[^;]* on public\.(profiles|institutions)/i)
  assert.match(all, /grant all on all tables in schema public to service_role/)
  assert.ok((all.match(/\$\$/g) || []).length % 2 === 0)
  assert.equal((all.match(/\(/g) || []).length, (all.match(/\)/g) || []).length)
  // todos os statements terminam em ; (último não-comentário)
  const last = all.trim().split('\n').filter((l) => l.trim() && !l.trim().startsWith('--')).pop()
  assert.match(last, /;$/)
})

test('os 3 ficheiros de migração e o ficheiro único não divergem no admin', () => {
  const m2 = read('supabase/migrations/002_bootstrap_admin.sql')
  assert.match(m2, /on conflict \(id\) do nothing/)
  assert.ok(all.includes(m2.slice(m2.indexOf('insert into public.profiles')).trim()))
})
