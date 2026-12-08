// TESTE: lógica pura (format.js, sessions.js)  ->  node --test tests/
import test from 'node:test'
import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import {
  normalizeUsername, isValidUsername, usernameToEmail, formatDuration,
  deltaPercent, trendOf, generatePassword,
} from '../src/lib/format.js'
import { normalizeSession, loadPending, savePending } from '../src/lib/sessions.js'

test('username -> email (normaliza e usa domínio reservado)', () => {
  assert.equal(normalizeUsername('  Maria.Silva '), 'maria.silva')
  assert.equal(usernameToEmail('Maria.Silva'), 'maria.silva@logiox.invalid')
  assert.equal(isValidUsername('ab'), false)
  assert.equal(isValidUsername('ana_01'), true)
  assert.equal(isValidUsername('a b c'), false)
  assert.equal(isValidUsername("x'; drop table--"), false)
  assert.equal(isValidUsername('a'.repeat(33)), false)
})

test('formatDuration', () => {
  assert.equal(formatDuration(0), '0 s')
  assert.equal(formatDuration(45), '45 s')
  assert.equal(formatDuration(125), '2 min')
  assert.equal(formatDuration(3700), '1 h 1 min')
  assert.equal(formatDuration(-5), '0 s')
  assert.equal(formatDuration(undefined), '0 s')
})

test('deltaPercent e trendOf (melhorou / desceu / estável / novo)', () => {
  assert.equal(deltaPercent(110, 100), 10)
  assert.equal(deltaPercent(80, 100), -20)
  assert.equal(deltaPercent(100, 100), 0)
  assert.equal(deltaPercent(50, null), null)
  assert.equal(deltaPercent(50, 0), null)
  assert.equal(deltaPercent(0, 0), 0)
  assert.equal(trendOf(10), 'up')
  assert.equal(trendOf(-10), 'down')
  assert.equal(trendOf(3), 'stable')
  assert.equal(trendOf(-4), 'stable')
  assert.equal(trendOf(5), 'up')
  assert.equal(trendOf(null), 'new')
})

test('generatePassword: tamanho, charset, sem ambíguos, aleatória', () => {
  const a = generatePassword(12, webcrypto)
  const b = generatePassword(12, webcrypto)
  assert.equal(a.length, 12)
  assert.match(a, /^[A-Za-z0-9]+$/)
  assert.doesNotMatch(a, /[0OIl1]/)
  assert.notEqual(a, b)
})

test('normalizeSession: caso válido vindo do Unity (JSON string)', () => {
  const raw = JSON.stringify({
    game_key: 'memoria', started_at: '2026-11-18T10:00:00.0000000Z',
    ended_at: '2026-11-18T10:05:30.0000000Z', score: 120, correct_count: 9, error_count: 1,
    level: 3, metrics_json: '{"reacao_ms":812}',
  })
  const s = normalizeSession(raw)
  assert.equal(s.game_key, 'memoria')
  assert.equal(s.duration_seconds, 330)
  assert.equal(s.score, 120)
  assert.deepEqual(s.metrics, { reacao_ms: 812 })
})

test('normalizeSession: rejeita lixo e limita valores absurdos', () => {
  assert.throws(() => normalizeSession('não é json'))
  assert.throws(() => normalizeSession({ game_key: '', started_at: new Date().toISOString() }))
  assert.throws(() => normalizeSession({ game_key: "a'b", started_at: new Date().toISOString() }))
  assert.throws(() => normalizeSession({ game_key: 'x', started_at: 'ontem' }))
  const s = normalizeSession({
    game_key: 'x', started_at: '2026-01-01T00:00:00Z', ended_at: '2025-01-01T00:00:00Z',
    score: 9e12, correct_count: -5, error_count: 'abc', level: 99999, metrics_json: '{{{',
  })
  assert.equal(s.duration_seconds, 0)           // fim antes do início -> 0
  assert.equal(s.score, 1_000_000)              // limitado
  assert.equal(s.correct_count, 0)              // negativo -> 0
  assert.equal(s.error_count, 0)                // NaN -> 0
  assert.equal(s.level, 1000)
  assert.deepEqual(s.metrics, {})               // JSON inválido -> {}
  const longo = normalizeSession({
    game_key: 'x', started_at: '2026-01-01T00:00:00Z', ended_at: '2026-01-02T00:00:00Z',
  })
  assert.equal(longo.duration_seconds, 14400)   // máx. 4 h (igual ao CHECK da BD)
})

test('normalizeSession: não aceita campos de dono/instituição vindos do jogo', () => {
  const s = normalizeSession({
    game_key: 'x', started_at: '2026-01-01T00:00:00Z', utente_id: 'outro', institution_id: 'outra',
  })
  assert.equal('utente_id' in s, false)
  assert.equal('institution_id' in s, false)
})

test('fila pendente é separada por utilizador', () => {
  const mem = new Map()
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
  savePending('u1', [{ a: 1 }], storage)
  savePending('u2', [{ b: 2 }], storage)
  assert.deepEqual(loadPending('u1', storage), [{ a: 1 }])
  assert.deepEqual(loadPending('u2', storage), [{ b: 2 }])
  assert.deepEqual(loadPending('u3', storage), [])
  mem.set('logiox_pending_sessions:u9', '{lixo')
  assert.deepEqual(loadPending('u9', storage), [])
})
