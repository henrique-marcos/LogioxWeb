<script setup>
import { ref, computed, onMounted } from 'vue'
import AppShell from '../../components/AppShell.vue'
import CredentialsBox from '../../components/CredentialsBox.vue'
import ResetPasswordDialog from '../../components/ResetPasswordDialog.vue'
import { supabase, manageUsers } from '../../lib/supabase'
import {
    generatePassword, isValidUsername, normalizeUsername, initials, avatarColor
} from '../../lib/format'

const items = ref([])
const loading = ref(false)
const error = ref('')

const dialog = ref(false)
const saving = ref(false)
const formError = ref('')
const form = ref(novoForm())
const created = ref(null)

const resetOpen = ref(false)
const resetTarget = ref(null)

const totalAtivas = computed(() => items.value.filter((i) => i.active).length)
const totalUtentes = computed(() => items.value.reduce((n, i) => n + Number(i.utentes_count || 0), 0))

function novoForm() {
    return { name: '', contact_email: '', full_name: '', username: '', password: generatePassword() }
}

async function carregar() {
    loading.value = true
    error.value = ''
    const { data, error: err } = await supabase.rpc('institution_overview')
    if (err) error.value = 'Não foi possível carregar as instituições.'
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
    if (form.value.name.trim().length < 2) return (formError.value = 'Indique o nome da instituição')
    if (!isValidUsername(form.value.username)) {
        return (formError.value = 'Utilizador inválido (3-32 caracteres: letras, números, ponto, hífen ou _)')
    }
    saving.value = true
    try {
        const username = normalizeUsername(form.value.username)
        await manageUsers('create_institution', {
            name: form.value.name,
            contact_email: form.value.contact_email || null,
            full_name: form.value.full_name || form.value.name,
            username,
            password: form.value.password
        })
        created.value = { username, password: form.value.password, title: 'Instituição criada' }
        dialog.value = false
        await carregar()
    } catch (e) {
        formError.value = e.message
    } finally {
        saving.value = false
    }
}

async function alternarAtivo(item) {
    const acao = item.active ? 'desativar' : 'ativar'
    if (!confirm(`Quer ${acao} "${item.name}"? ${item.active ? 'Ninguém desta instituição conseguirá entrar.' : ''}`)) return
    try {
        await manageUsers('set_active', { target_id: item.login_user_id, active: !item.active })
        await carregar()
    } catch (e) {
        error.value = e.message
    }
}

function abrirReset(item) {
    resetTarget.value = { id: item.login_user_id, username: item.login_username, name: item.name }
    resetOpen.value = true
}

function resetFeito({ username, password }) {
    created.value = { username, password, title: 'Palavra-passe alterada' }
}

function data(v) {
    return v ? new Date(v).toLocaleDateString('pt-PT') : '—'
}

onMounted(carregar)
</script>

<template>
    <AppShell title="Instituições" subtitle="Crie e gira os acessos das instituições que usam a Logiox.">
        <template #actions>
            <button type="button" class="lx-btn lx-btn--primary" @click="abrirNovo">
                <span class="mdi mdi-plus" aria-hidden="true"></span>
                Nova instituição
            </button>
        </template>

        <div class="lx-stats">
            <div class="lx-card lx-stat" style="--accent: #4f46e5">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Instituições</span>
                    <span class="lx-stat__icon mdi mdi-domain" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ items.length }}</div>
            </div>
            <div class="lx-card lx-stat" style="--accent: #15803d">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Ativas</span>
                    <span class="lx-stat__icon mdi mdi-check-circle-outline" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ totalAtivas }}</div>
            </div>
            <div class="lx-card lx-stat" style="--accent: #0b7f7c">
                <div class="lx-stat__top">
                    <span class="lx-stat__label">Utentes no total</span>
                    <span class="lx-stat__icon mdi mdi-account-group-outline" aria-hidden="true"></span>
                </div>
                <div class="lx-stat__value">{{ totalUtentes }}</div>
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
                <h3>Ainda não há instituições</h3>
                <p>Crie a primeira para lhe dar acesso à Logiox.</p>
                <button type="button" class="lx-btn lx-btn--primary" @click="abrirNovo">
                    <span class="mdi mdi-plus" aria-hidden="true"></span>
                    Nova instituição
                </button>
            </div>

            <div v-else class="lx-table-wrap">
                <table class="lx-table">
                    <thead>
                        <tr>
                            <th>Instituição</th>
                            <th>Utilizador</th>
                            <th>Utentes</th>
                            <th>Última atividade</th>
                            <th>Estado</th>
                            <th class="is-right">Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="i in items" :key="i.id">
                            <td>
                                <div class="lx-person">
                                    <span class="lx-avatar" :style="{ '--av': avatarColor(i.name) }">{{ initials(i.name) }}</span>
                                    <div>
                                        <div class="lx-person__name">{{ i.name }}</div>
                                        <div v-if="i.contact_email" class="lx-sub">{{ i.contact_email }}</div>
                                    </div>
                                </div>
                            </td>
                            <td><span class="lx-code">{{ i.login_username }}</span></td>
                            <td class="is-num">{{ i.utentes_count }}</td>
                            <td>{{ data(i.last_activity) }}</td>
                            <td>
                                <span class="lx-chip" :class="i.active ? 'lx-chip--ok' : 'lx-chip--off'">
                                    {{ i.active ? 'Ativa' : 'Desativada' }}
                                </span>
                            </td>
                            <td class="is-right">
                                <button type="button" class="lx-btn lx-btn--icon" title="Nova palavra-passe"
                                        aria-label="Nova palavra-passe" @click="abrirReset(i)">
                                    <span class="mdi mdi-key-outline" aria-hidden="true"></span>
                                </button>
                                <button type="button" class="lx-btn lx-btn--icon"
                                        :title="i.active ? 'Desativar' : 'Ativar'"
                                        :aria-label="i.active ? 'Desativar' : 'Ativar'" @click="alternarAtivo(i)">
                                    <span class="mdi" :class="i.active ? 'mdi-account-off-outline' : 'mdi-account-check-outline'" aria-hidden="true"></span>
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </div>

        <v-dialog v-model="dialog" max-width="500">
            <div class="lx-dialog">
                <div class="lx-dialog__head">
                    <h2>Nova instituição</h2>
                    <p>Cria também o acesso da instituição à plataforma.</p>
                </div>
                <div class="lx-dialog__body">
                    <v-text-field v-model="form.name" label="Nome da instituição" />
                    <v-text-field v-model="form.contact_email" label="Email de contacto (opcional)" />
                    <v-text-field v-model="form.full_name" label="Nome do responsável (opcional)" />
                    <v-text-field v-model="form.username" label="Utilizador de acesso" autocapitalize="none" />
                    <v-text-field
                        v-model="form.password"
                        label="Palavra-passe (mín. 8)"
                        append-inner-icon="mdi-refresh"
                        autocomplete="off"
                        @click:append-inner="form.password = generatePassword()"
                    />
                    <div v-if="formError" class="lx-alert lx-alert--error" role="alert">
                        <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
                        {{ formError }}
                    </div>
                </div>
                <div class="lx-dialog__foot">
                    <button type="button" class="lx-btn lx-btn--ghost" @click="dialog = false">Cancelar</button>
                    <button type="button" class="lx-btn lx-btn--primary" :disabled="saving" @click="guardar">
                        {{ saving ? 'A criar...' : 'Criar instituição' }}
                    </button>
                </div>
            </div>
        </v-dialog>

        <ResetPasswordDialog v-model="resetOpen" :target="resetTarget" @done="resetFeito" />
    </AppShell>
</template>
