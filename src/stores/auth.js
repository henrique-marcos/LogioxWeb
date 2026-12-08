import { reactive } from 'vue'
import { supabase } from '../lib/supabase'
import { usernameToEmail } from '../lib/format'

export const auth = reactive({
  ready: false,
  session: null,
  profile: null, // { id, role, username, full_name, institution_id, active }
})

let initPromise = null

async function loadProfile(session) {
  auth.session = session
  if (!session) {
    auth.profile = null
    return
  }
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role, username, full_name, institution_id, active')
    .eq('id', session.user.id)
    .maybeSingle()

  if (error || !data || !data.active) {
    // sem perfil (ou desativado): não deixar a sessão aberta
    await supabase.auth.signOut()
    auth.session = null
    auth.profile = null
    return
  }
  auth.profile = data
}

export function initAuth() {
  if (!initPromise) {
    initPromise = (async () => {
      const { data } = await supabase.auth.getSession()
      await loadProfile(data.session)
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          auth.session = null
          auth.profile = null
        } else if (event === 'TOKEN_REFRESHED' && session) {
          auth.session = session
        }
      })
      auth.ready = true
    })()
  }
  return initPromise
}

export async function login(username, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  })
  // mensagem genérica: não revelar se o utilizador existe
  if (error || !data.session) throw new Error('Utilizador ou palavra-passe incorretos')
  await loadProfile(data.session)
  if (!auth.profile) throw new Error('Conta desativada ou sem acesso. Contacte a sua instituição.')
  return auth.profile
}

export async function logout() {
  await supabase.auth.signOut()
  auth.session = null
  auth.profile = null
}

export function homeFor(role) {
  if (role === 'admin') return '/admin'
  if (role === 'institution') return '/instituicao'
  if (role === 'utente') return '/jogo'
  return '/login'
}
