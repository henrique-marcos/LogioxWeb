import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error('Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ficheiro .env')
}

// Só a chave "anon" vive no frontend. A segurança vem das políticas RLS.
export const supabase = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true },
})

// Chama a Edge Function que cria/gere contas (a chave privilegiada fica só no servidor)
export async function manageUsers(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('manage-users', {
    body: { action, ...payload },
  })
  if (error) {
    let message = error.message
    try {
      const body = await error.context.json()
      if (body?.error) message = body.error
    } catch { /* sem corpo JSON */ }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}
