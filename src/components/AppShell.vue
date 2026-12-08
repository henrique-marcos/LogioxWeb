<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { auth, logout } from '../stores/auth'
import { initials, avatarColor } from '../lib/format'

defineProps({
    title: { type: String, default: '' },
    subtitle: { type: String, default: '' }
})

const router = useRouter()
const papeis = { admin: 'Administrador', institution: 'Instituição', utente: 'Utente' }

const papel = computed(() => papeis[auth.profile?.role] ?? '')
const nome = computed(() => auth.profile?.full_name ?? '')

const nav = computed(() => {
    const role = auth.profile?.role
    if (role === 'admin') {
        return [
            { to: '/admin', icon: 'mdi-domain', label: 'Instituições' },
            { to: '/jogo', icon: 'mdi-gamepad-variant-outline', label: 'Testar jogo' }
        ]
    }
    if (role === 'institution') {
        return [
            { to: '/instituicao', icon: 'mdi-account-group-outline', label: 'Utentes' },
            { to: '/jogo', icon: 'mdi-gamepad-variant-outline', label: 'Testar jogo' }
        ]
    }
    return [
        { to: '/jogo', icon: 'mdi-play-circle-outline', label: 'Jogar' },
        { to: '/relatorio', icon: 'mdi-chart-line', label: 'O meu relatório' }
    ]
})

async function sair() {
    await logout()
    router.replace({ name: 'login' })
}
</script>

<template>
    <div class="lx-shell">
        <aside class="lx-side">
            <div class="lx-brand">
                <img src="/logo.png" alt="" width="42" height="42" />
                <div>
                    <strong>Logiox</strong>
                    <small>{{ papel }}</small>
                </div>
            </div>

            <nav class="lx-nav" aria-label="Principal">
                <router-link v-for="n in nav" :key="n.to" :to="n.to">
                    <span class="mdi" :class="n.icon" aria-hidden="true"></span>
                    {{ n.label }}
                </router-link>
            </nav>

            <div class="lx-user">
                <div class="lx-user__who">
                    <span class="lx-avatar lx-avatar--ring">{{ initials(nome) }}</span>
                    <div>
                        <div class="lx-user__name">{{ nome }}</div>
                        <div class="lx-user__role">{{ papel }}</div>
                    </div>
                </div>
                <button type="button" class="lx-btn lx-btn--side" title="Terminar sessão" aria-label="Terminar sessão" @click="sair">
                    <span class="mdi mdi-logout" aria-hidden="true"></span>
                    <span class="lx-side__label">Terminar sessão</span>
                </button>
            </div>
        </aside>

        <main class="lx-main">
            <div class="lx-container">
                <header class="lx-page-head">
                    <div>
                        <h1>{{ title }}</h1>
                        <p v-if="subtitle">{{ subtitle }}</p>
                    </div>
                    <div class="lx-page-head__actions">
                        <slot name="actions" />
                    </div>
                </header>
                <slot />
            </div>
        </main>
    </div>
</template>
