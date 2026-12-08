<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { login, homeFor } from '../stores/auth'

const router = useRouter()

const username = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function entrar() {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
        const profile = await login(username.value, password.value)
        router.replace(homeFor(profile.role))
    } catch (e) {
        error.value = e.message
    } finally {
        loading.value = false
    }
}
</script>

<template>
    <div class="login-page">
        <section class="login-brand" aria-hidden="true">
            <div class="login-brand__logo">
                <img src="/logo.png" alt="" width="40" height="40" />
                Logiox
            </div>

            <div class="login-brand__hero">
                <img src="/logo.png" alt="" width="360" height="360" />
            </div>

            <div>
                <h2>Estimulação cognitiva, acompanhada de perto.</h2>
                <p>
                    Jogos pensados para cada utente e relatórios claros para que as instituições
                    vejam a evolução ao longo do tempo.
                </p>
            </div>
        </section>

        <section class="login-side">
            <div class="login-card">
                <h1>Bem-vindo de volta</h1>
                <p>Inicie sessão para continuar.</p>

                <form @submit.prevent="entrar">
                    <div class="login-field">
                        <label for="username">Nome de utilizador</label>
                        <div class="login-input">
                            <span class="mdi mdi-account-outline" aria-hidden="true"></span>
                            <input
                                id="username"
                                v-model="username"
                                type="text"
                                placeholder="O seu utilizador"
                                autocomplete="username"
                                autocapitalize="none"
                                spellcheck="false"
                                required
                            />
                        </div>
                    </div>

                    <div class="login-field">
                        <label for="password">Palavra-passe</label>
                        <div class="login-input">
                            <span class="mdi mdi-lock-outline" aria-hidden="true"></span>
                            <input
                                id="password"
                                v-model="password"
                                type="password"
                                placeholder="A sua palavra-passe"
                                autocomplete="current-password"
                                required
                            />
                        </div>
                    </div>

                    <div v-if="error" class="lx-alert lx-alert--error" role="alert">
                        <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
                        {{ error }}
                    </div>

                    <button type="submit" class="lx-btn lx-btn--primary" :disabled="loading">
                        {{ loading ? 'A entrar...' : 'Entrar' }}
                        <span class="mdi mdi-arrow-right" aria-hidden="true"></span>
                    </button>
                </form>

                <div class="login-foot">Logiox · Plataforma de estimulação cognitiva</div>
            </div>
        </section>
    </div>
</template>
