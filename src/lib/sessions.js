// Validação/normalização das sessões de jogo enviadas pelo Unity.
// Nada do que vem do jogo é de confiança: o servidor volta a validar (CHECKs + RLS).

const MAX_DURATION = 4 * 3600
const PENDING_KEY = 'logiox_pending_sessions'

function clampInt(value, min, max) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

export function normalizeSession(raw) {
  const o = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!o || typeof o !== 'object') throw new Error('Sessão inválida')

  const game_key = String(o.game_key ?? '').trim()
  if (!/^[A-Za-z0-9_-]{1,50}$/.test(game_key)) throw new Error('game_key inválida')

  const started = new Date(o.started_at)
  if (Number.isNaN(started.getTime())) throw new Error('started_at inválido')

  let ended = o.ended_at ? new Date(o.ended_at) : null
  if (!ended || Number.isNaN(ended.getTime())) {
    ended = new Date(started.getTime() + clampInt(o.duration_seconds, 0, MAX_DURATION) * 1000)
  }
  if (ended < started) ended = started

  let metrics = o.metrics ?? o.metrics_json ?? {}
  if (typeof metrics === 'string') {
    try { metrics = JSON.parse(metrics) } catch { metrics = {} }
  }
  if (typeof metrics !== 'object' || metrics === null || Array.isArray(metrics)) metrics = {}
  if (JSON.stringify(metrics).length > 4000) metrics = {}

  return {
    game_key,
    started_at: started.toISOString(),
    ended_at: ended.toISOString(),
    duration_seconds: clampInt((ended - started) / 1000, 0, MAX_DURATION),
    score: clampInt(o.score, 0, 1_000_000),
    correct_count: clampInt(o.correct_count, 0, 100_000),
    error_count: clampInt(o.error_count, 0, 100_000),
    level: clampInt(o.level, 0, 1000),
    metrics,
  }
}

// Fila local para sessões que falharam (ex.: sem rede). Separada POR utilizador,
// para que num computador partilhado não sejam atribuídas a outra pessoa.
const pendingKey = (userId) => `${PENDING_KEY}:${userId}`

export function loadPending(userId, storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage.getItem(pendingKey(userId)) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function savePending(userId, list, storage = globalThis.localStorage) {
  try {
    storage.setItem(pendingKey(userId), JSON.stringify(list.slice(-50)))
  } catch {
    /* storage cheio/indisponível: ignorar */
  }
}
