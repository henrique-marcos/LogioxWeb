<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import AppShell from '../../components/AppShell.vue'
import CredentialsBox from '../../components/CredentialsBox.vue'
import ResetPasswordDialog from '../../components/ResetPasswordDialog.vue'
import { supabase, manageUsers } from '../../lib/supabase'
import {
    generatePassword, isValidUsername, normalizeUsername, initials, avatarColor
} from '../../lib/format'

const router = useRouter()

const items = ref([])
const loading = ref(false)
const error = ref('')
const search = ref('')

const dialog = ref(false)
const saving = ref(false)
const formError = ref('')
const form = ref(novoForm())
const created = ref(null)

const resetOpen = ref(false)
const resetTarget = ref(null)

function novoForm() {
    return { full_name: '', username: '', password: generatePassword(10), birth_date: '', notes: '' }
}

const filtrados = computed(() => {
    const q = search.value.trim().toLowerCase()
    if (!q) return items.value
    return items.value.filter(
        (u) => u.full_name.toLowerCase().includes(q) || u.username.includes(q)
    )
})

const totalAtivos = computed(() => items.value.filter((u) => u.active).length)
const totalSessoes = computed(() => items.value.reduce((n, u) => n + Number(u.sessions_30d || 0), 0))

async function carregar() {
    loading.value = true
    error.value = ''
    const { data, error: err } = await supabase.rpc('institution_utentes')
    if (err) error.value = 'Não foi possível carregar os utentes.'
    else items.value = data
    loading.value = false
}

function abrirNovo() {
    form.value = novoForm()
    formError.value = ''
    dialog.value = true
}

async function guardar() {
    formError.value = ''
    if (form.value.full_name.trim().length < 2) return (formError.value = 'Indique o nome do utente')
    if (!isValidUsername(form.value.username)) {
        return (formError.value = 'Utilizador inválido (3-32 caracteres: letras, números, ponto, hífen ou _)')
    }
    saving.value = true
    try {
        const username = normalizeUsername(form.value.username)
        await manageUsers('create_utente', {
            full_name: form.value.full_name,
            username,
            password: form.value.password,
            birth_date: form.value.birth_date || null,
            notes: form.value.notes || null
        })
        created.value = { username, password: form.value.password, title: 'Utente criado' }
        dialog.value = false
        await carregar()
    } catch (e) {
        formError.value = e.message
    } finally {
        saving.value = false
    }
}

async function alternarAtivo(u) {
    const acao = u.active ? 'desativar' : 'ativar'
    if (!confirm(`Quer ${acao} a conta de "${u.full_name}"? Os dados e o histórico mantêm-se.`)) return
    try {
        await manageUsers('set_active', { target_id: u.id, active: !u.active })
        await carregar()
    } catch (e) {
        error.value = e.message
    }
}

function abrirReset(u) {
    resetTarget.value = { id: u.id, username: u.username, name: u.full_name }
    resetOpen.value = true
}

function resetFeito({ username, password }) {
    created.value = { username, password, title: 'Palavra-passe alterada' }
}

function data(v) {
    return v ? new Date(v).toLocaleDateString('pt-PT') : 'Nunca'
}

onMounted(carregar)
</script>

<template>
    <AppShell title="Utentes" subtitle="Crie contas, acompanhe a atividade e abra os relatórios de cada utente.">
        <template #actions>
            <label class="lx-search">
                <span class="mdi mdi-magnify" aria-hidden="true"></span>
                <input v-model="search" type="search" placeholder="Pesquisar utente" aria-label="Pesquisar utente" />
            </label>
            <button type="button" class="lx-btn lx-btn--primary" @click="abrirNovo">
                <span class="mdi mdi-plus" aria-hidden="true"></span>
                Novo utente
            </button>
        </template>

        <div class="lx-stats">
            <div class="lx-card lx-stat" style="--accent: #4f46e5">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Utentes</span>
                    <span class="lx-stat__icon mdi mdi-account-group-outline" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ items.length }}</div>
            </div>
            <div class="lx-card lx-stat" style="--accent: #15803d">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Contas ativas</span>
                    <span class="lx-stat__icon mdi mdi-check-circle-outline" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ totalAtivos }}</div>
            </div>
            <div class="lx-card lx-stat" style="--accent: #0b7f7c">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Jogos nos últimos 30 dias</span>
                    <span class="lx-stat__icon mdi mdi-gamepad-variant-outline" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ totalSessoes }}</div>
            </div>
        </div>

        <CredentialsBox
            v-if="created"
            :title="created.title"
            :username="created.username"
            :password="created.password"
            @close="created = null"
        />
        <div v-if="error" class="lx-alert lx-alert--error" role="alert">
            <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
            {{ error }}
        </div>

        <div class="lx-card">
            <div v-if="loading" class="lx-loading"></div>

            <div v-if="!items.length && !loading" class="lx-empty">
                <img src="/logo.png" alt="" />
                <h3>Ainda não tem utentes</h3>
                <p>Crie a primeira conta para o utente poder jogar e ter relatório.</p>
                <button type="button" class="lx-btn lx-btn--primary" @click="abrirNovo">
                    <span class="mdi mdi-plus" aria-hidden="true"></span>
                    Novo utente
                </button>
            </div>

            <div v-else class="lx-table-wrap">
                <table class="lx-table">
                    <thead>
                        <tr>
                            <th>Utente</th>
                            <th>Utilizador</th>
                            <th>Última sessão</th>
                            <th>Jogos (30 dias)</th>
                            <th>Estado</th>
                            <th class="is-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="u in filtrados" :key="u.id">
                            <td>
                                <div class="lx-person">
                                    <span class="lx-avatar" :style="{ '--av': avatarColor(u.full_name) }">{{ initials(u.full_name) }}</span>
                                    <div>
                                        <div class="lx-person__name">{{ u.full_name }}</div>
                                        <div v-if="u.notes" class="lx-sub" :title="u.notes">{{ u.notes.slice(0, 48) }}{{ u.notes.length > 48 ? '…' : '' }}</div>
                                    </div>
                                </div>
                            </td>
                            <td><span class="lx-code">{{ u.username }}</span></td>
                            <td>{{ data(u.last_played_at) }}</td>
                            <td class="is-num">{{ u.sessions_30d }}</td>
                            <td>
                                <span class="lx-chip" :class="u.active ? 'lx-chip--ok' : 'lx-chip--off'">
                                    {{ u.active ? 'Ativo' : 'Desativado' }}
                                </span>
                            </td>
                            <td class="is-right">
                                <button type="button" class="lx-btn lx-btn--icon" title="Ver relatório" aria-label="Ver relatório"
                                        @click="router.push({ name: 'relatorio-utente', params: { id: u.id } })">
                                    <span class="mdi mdi-chart-line" aria-hidden="true"></span>
                                </button>
                                <button type="button" class="lx-btn lx-btn--icon" title="Nova palavra-passe"
                                        aria-label="Nova palavra-passe" @click="abrirReset(u)">
                                    <span class="mdi mdi-key-outline" aria-hidden="true"></span>
                                </button>
                                <button type="button" class="lx-btn lx-btn--icon"
                                        :title="u.active ? 'Desativar' : 'Ativar'"
                                        :aria-label="u.active ? 'Desativar' : 'Ativar'" @click="alternarAtivo(u)">
                                    <span class="mdi" :class="u.active ? 'mdi-account-off-outline' : 'mdi-account-check-outline'" aria-hidden="true"></span>
                                </button>
                            </td>
                        </tr>
                        <tr v-if="!filtrados.length">
                            <td colspan="6" class="lx-empty">Nenhum utente corresponde à pesquisa.</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <v-dialog v-model="dialog" max-width="500">
            <div class="lx-dialog">
                <div class="lx-dialog__head">
                    <h2>Novo utente</h2>
                    <p>O utente entra com o utilizador e a palavra-passe que definir aqui.</p>
                </div>
                <div class="lx-dialog__body">
                    <v-text-field v-model="form.full_name" label="Nome do utente" />
                    <v-text-field v-model="form.username" label="Utilizador de acesso" autocapitalize="none" />
                    <v-text-field
                        v-model="form.password"
                        label="Palavra-passe (mín. 6)"
                        append-inner-icon="mdi-refresh"
                        autocomplete="off"
                        @click:append-inner="form.password = generatePassword(10)"
                    />
                    <v-text-field v-model="form.birth_date" type="date" label="Data de nascimento (opcional)" />
                    <v-textarea
                        v-model="form.notes"
                        label="Notas internas (opcional)"
                        hint="Não escreva diagnósticos nem dados de saúde."
                        persistent-hint
                        rows="2"
                        counter="2000"
                    />
                    <div v-if="formError" class="lx-alert lx-alert--error" role="alert" style="margin-top: 14px">
                        <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
                        {{ formError }}
                    </div>
                </div>
                <div class="lx-dialog__foot">
                    <button type="button" class="lx-btn lx-btn--ghost" @click="dialog = false">Cancelar</button>
                    <button type="button" class="lx-btn lx-btn--primary" :disabled="saving" @click="guardar">
                        {{ saving ? 'A criar...' : 'Criar utente' }}
                    </button>
                </div>
            </div>
        </v-dialog>

        <ResetPasswordDialog v-model="resetOpen" :target="resetTarget" @done="resetFeito" />
    </AppShell>
</template>
