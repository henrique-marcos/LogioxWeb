<script setup>
import { useRoute, useRouter } from 'vue-router'
import UnityGame from '../components/UnityGame.vue'
import { auth, logout, homeFor } from '../stores/auth'

const router = useRouter()
const route = useRoute()

async function sair() {
    await logout()
    router.replace({ name: 'login' })
}
</script>

<template>
    <div>
        <UnityGame :requested-version="String(route.query.v || '')" />

        <div class="game-controls">
            <button
                v-if="auth.profile?.role === 'utente'"
                type="button"
                class="game-btn"
                title="O meu relatório"
                aria-label="O meu relatório"
                @click="router.push({ name: 'meu-relatorio' })"
            >
                <span class="mdi mdi-chart-line" aria-hidden="true"></span>
            </button>
            <button
                v-else
                type="button"
                class="game-btn"
                title="Voltar à gestão"
                aria-label="Voltar à gestão"
                @click="router.push(homeFor(auth.profile.role))"
            >
                <span class="mdi mdi-arrow-left" aria-hidden="true"></span>
            </button>
            <button type="button" class="game-btn" title="Terminar sessão" aria-label="Terminar sessão" @click="sair">
                <span class="mdi mdi-logout" aria-hidden="true"></span>
            </button>
        </div>
    </div>
</template>
