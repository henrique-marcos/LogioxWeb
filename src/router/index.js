import { createRouter, createWebHistory } from 'vue-router'
import { auth, initAuth, homeFor } from '../stores/auth'

const routes = [
  { path: '/', redirect: '/login' },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { public: true },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('../views/admin/InstitutionsView.vue'),
    meta: { roles: ['admin'] },
  },
  {
    path: '/instituicao',
    name: 'instituicao',
    component: () => import('../views/institution/UtentesView.vue'),
    meta: { roles: ['institution'] },
  },
  {
    path: '/instituicao/utentes/:id',
    name: 'relatorio-utente',
    component: () => import('../views/ReportView.vue'),
    meta: { roles: ['institution'] },
  },
  {
    path: '/relatorio',
    name: 'meu-relatorio',
    component: () => import('../views/ReportView.vue'),
    meta: { roles: ['utente'] },
  },
  {
    path: '/jogo',
    name: 'jogo',
    component: () => import('../views/GameView.vue'),
    meta: { roles: ['admin', 'institution', 'utente'] },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// A proteção real está no Supabase (RLS). Isto é só UX: levar cada papel à sua área.
router.beforeEach(async (to) => {
  await initAuth()
  const profile = auth.profile

  if (!profile) {
    return to.meta.public ? true : { name: 'login' }
  }
  if (to.name === 'login') return homeFor(profile.role)
  if (to.meta.roles && !to.meta.roles.includes(profile.role)) return homeFor(profile.role)
  return true
})

export default router
