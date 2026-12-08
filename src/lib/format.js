// Funções puras (sem Vue/Supabase) — testáveis em Node.

// Domínio reservado (.invalid nunca recebe emails): o Supabase exige email,
// mas os utilizadores entram apenas com "nome de utilizador".
export const EMAIL_DOMAIN = 'logiox.invalid'

export function normalizeUsername(u) {
  return String(u ?? '').trim().toLowerCase()
}

export function isValidUsername(u) {
  return /^[a-z0-9._-]{3,32}$/.test(normalizeUsername(u))
}

export function usernameToEmail(u) {
  return `${normalizeUsername(u)}@${EMAIL_DOMAIN}`
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min`
  return `${s} s`
}

// Variação percentual entre o período atual e o anterior (null = sem base de comparação)
export function deltaPercent(current, previous) {
  if (current == null || previous == null) return null
  const c = Number(current)
  const p = Number(previous)
  if (!Number.isFinite(c) || !Number.isFinite(p)) return null
  if (p === 0) return c === 0 ? 0 : null
  return Math.round(((c - p) / p) * 100)
}

// 'up' | 'down' | 'stable' | 'new'
export function trendOf(delta, threshold = 5) {
  if (delta == null) return 'new'
  if (delta >= threshold) return 'up'
  if (delta <= -threshold) return 'down'
  return 'stable'
}

// Palavra-passe aleatória sem caracteres ambíguos (0/O, 1/l/I)
export function generatePassword(length = 12, rnd = globalThis.crypto) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
  const bytes = new Uint32Array(length)
  rnd.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length]
  return out
}

// Iniciais para o avatar ("Maria Silva" -> "MS")
export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  const first = parts[0][0]
  const last = parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? '')
  return (first + last).toUpperCase()
}

// Cor estável por nome, tirada do espetro da logo (todas com contraste >= 4.5 com texto branco (testado))
export const AVATAR_COLORS = ['#c2410c', '#237a35', '#0b7f7c', '#1864ab', '#6741d9', '#c2255c']
export function avatarColor(name) {
  let h = 0
  for (const ch of String(name ?? '')) h = (h * 31 + ch.codePointAt(0)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}
