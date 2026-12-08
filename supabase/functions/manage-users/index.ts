// Edge Function: manage-users
// É a ÚNICA parte do sistema que usa a service_role. Nunca expor essa chave no frontend.
//
// Ações (body JSON: { action, ... }):
//   create_institution  (admin)        { name, contact_email?, username, full_name, password }
//   create_utente       (instituição)  { username, full_name, password, birth_date?, notes? }
//   reset_password      (admin -> instituições | instituição -> os seus utentes) { target_id, password }
//   set_active          (idem)         { target_id, active }
//
// A instituição do utente é SEMPRE a do utilizador autenticado, nunca vem do body.

import { createClient } from 'npm:@supabase/supabase-js@2'

const EMAIL_DOMAIN = 'logiox.invalid'
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/
const MIN_PASSWORD: Record<string, number> = { institution: 8, utente: 6 }
const BAN_FOREVER = '876000h'

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// deno-lint-ignore no-explicit-any
type Admin = any

const toEmail = (username: string) => `${username}@${EMAIL_DOMAIN}`

function cleanText(value: unknown, field: string, min: number, max: number): string {
  const v = String(value ?? '').trim()
  if (v.length < min || v.length > max) {
    throw new HttpError(400, `Campo inválido: ${field}`)
  }
  return v
}

function cleanUsername(value: unknown): string {
  const v = String(value ?? '').trim().toLowerCase()
  if (!USERNAME_RE.test(v)) {
    throw new HttpError(400, 'Nome de utilizador inválido (3-32 caracteres: letras, números, ponto, hífen ou _)')
  }
  return v
}

function cleanPassword(value: unknown, role: string): string {
  const v = String(value ?? '')
  const min = MIN_PASSWORD[role] ?? 8
  if (v.length < min || v.length > 72) {
    throw new HttpError(400, `A palavra-passe deve ter entre ${min} e 72 caracteres`)
  }
  return v
}

async function createAccount(
  admin: Admin,
  a: { username: string; password: string; full_name: string; role: string; institution_id: string },
): Promise<string> {
  const { data, error } = await admin.auth.admin.createUser({
    email: toEmail(a.username),
    password: a.password,
    email_confirm: true,
  })
  if (error || !data?.user) {
    if (/already|registered|exists/i.test(error?.message ?? '')) {
      throw new HttpError(409, 'Esse nome de utilizador já existe')
    }
    throw new HttpError(400, 'Não foi possível criar a conta')
  }
  const id = data.user.id
  const { error: pErr } = await admin.from('profiles').insert({
    id,
    role: a.role,
    institution_id: a.institution_id,
    username: a.username,
    full_name: a.full_name,
  })
  if (pErr) {
    await admin.auth.admin.deleteUser(id) // rollback
    if (pErr.code === '23505') throw new HttpError(409, 'Esse nome de utilizador já existe')
    throw new HttpError(500, 'Erro ao guardar o perfil')
  }
  return id
}

type Caller = { id: string; role: string; institution_id: string | null }
type Target = { id: string; role: string; institution_id: string | null; active: boolean }

// Quem pode gerir quem
function assertCanManage(caller: Caller, target: Target) {
  if (caller.role === 'admin') {
    if (target.role !== 'institution') throw new HttpError(403, 'Sem permissão')
    return
  }
  if (caller.role === 'institution') {
    if (target.role !== 'utente' || target.institution_id !== caller.institution_id) {
      throw new HttpError(403, 'Sem permissão')
    }
    return
  }
  throw new HttpError(403, 'Sem permissão')
}

async function loadTarget(admin: Admin, targetId: unknown): Promise<Target> {
  const id = String(targetId ?? '')
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'Utilizador inválido')
  const { data } = await admin
    .from('profiles')
    .select('id, role, institution_id, active')
    .eq('id', id)
    .maybeSingle()
  if (!data) throw new HttpError(404, 'Utilizador não encontrado')
  return data as Target
}

async function setBan(admin: Admin, userId: string, banned: boolean) {
  await admin.auth.admin.updateUserById(userId, { ban_duration: banned ? BAN_FOREVER : 'none' })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!token) throw new HttpError(401, 'Sem sessão')

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    const { data: userData, error: userErr } = await admin.auth.getUser(token)
    if (userErr || !userData?.user) throw new HttpError(401, 'Sessão inválida')

    const { data: caller } = await admin
      .from('profiles')
      .select('id, role, institution_id, active')
      .eq('id', userData.user.id)
      .maybeSingle()
    if (!caller || !caller.active) throw new HttpError(403, 'Conta desativada')

    if (caller.institution_id) {
      const { data: inst } = await admin
        .from('institutions')
        .select('active')
        .eq('id', caller.institution_id)
        .maybeSingle()
      if (!inst?.active) throw new HttpError(403, 'Instituição desativada')
    }

    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      throw new HttpError(400, 'Pedido inválido')
    }

    switch (body.action) {
      case 'create_institution': {
        if (caller.role !== 'admin') throw new HttpError(403, 'Sem permissão')
        const name = cleanText(body.name, 'nome', 2, 120)
        const contact = body.contact_email ? cleanText(body.contact_email, 'email', 3, 200) : null
        const username = cleanUsername(body.username)
        const fullName = cleanText(body.full_name, 'responsável', 2, 120)
        const password = cleanPassword(body.password, 'institution')

        const { data: inst, error: iErr } = await admin
          .from('institutions')
          .insert({ name, contact_email: contact })
          .select('id')
          .single()
        if (iErr || !inst) throw new HttpError(500, 'Erro ao criar a instituição')

        try {
          const userId = await createAccount(admin, {
            username, password, full_name: fullName, role: 'institution', institution_id: inst.id,
          })
          return json({ institution_id: inst.id, user_id: userId })
        } catch (e) {
          await admin.from('institutions').delete().eq('id', inst.id) // rollback
          throw e
        }
      }

      case 'create_utente': {
        if (caller.role !== 'institution' || !caller.institution_id) {
          throw new HttpError(403, 'Sem permissão')
        }
        const username = cleanUsername(body.username)
        const fullName = cleanText(body.full_name, 'nome', 2, 120)
        const password = cleanPassword(body.password, 'utente')
        const notes = body.notes ? cleanText(body.notes, 'notas', 1, 2000) : null
        const birth = body.birth_date ? String(body.birth_date) : null
        if (birth && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) throw new HttpError(400, 'Data de nascimento inválida')

        const userId = await createAccount(admin, {
          username, password, full_name: fullName, role: 'utente',
          institution_id: caller.institution_id,
        })
        const { error: uErr } = await admin
          .from('utentes')
          .insert({ id: userId, birth_date: birth, notes })
        if (uErr) {
          await admin.auth.admin.deleteUser(userId) // rollback (apaga o perfil em cascata)
          throw new HttpError(400, 'Dados do utente inválidos')
        }
        return json({ user_id: userId })
      }

      case 'reset_password': {
        const target = await loadTarget(admin, body.target_id)
        assertCanManage(caller as Caller, target)
        const password = cleanPassword(body.password, target.role)
        const { error } = await admin.auth.admin.updateUserById(target.id, { password })
        if (error) throw new HttpError(400, 'Não foi possível alterar a palavra-passe')
        return json({ ok: true })
      }

      case 'set_active': {
        const target = await loadTarget(admin, body.target_id)
        assertCanManage(caller as Caller, target)
        const active = body.active === true

        if (target.role === 'institution') {
          // (des)ativar a instituição inteira
          await admin.from('institutions').update({ active }).eq('id', target.institution_id)
          await admin.from('profiles').update({ active }).eq('id', target.id)
          const { data: members } = await admin
            .from('profiles')
            .select('id, active')
            .eq('institution_id', target.institution_id)
          for (const m of members ?? []) {
            // ao reativar, só desbloqueia quem não foi desativado individualmente
            await setBan(admin, m.id, active ? !m.active : true)
          }
        } else {
          await admin.from('profiles').update({ active }).eq('id', target.id)
          await setBan(admin, target.id, !active)
        }
        return json({ ok: true })
      }

      default:
        throw new HttpError(400, 'Ação desconhecida')
    }
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status)
    console.error(e)
    return json({ error: 'Erro interno' }, 500)
  }
})
