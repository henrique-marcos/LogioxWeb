<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { supabase } from '../lib/supabase'
import { auth } from '../stores/auth'
import { normalizeSession, loadPending, savePending } from '../lib/sessions'
import { MANIFEST_URL, resolveVersion, buildConfig } from '../lib/gameVersions'

const props = defineProps({
    // Só admin/instituição podem testar outra versão (?v=1.0). Utentes jogam sempre a mais recente.
    requestedVersion: { type: String, default: '' }
})

const canvas = ref(null)
const progress = ref(0)
const loading = ref(true)
const error = ref('')

let unityInstance = null
let unityScript = null
let currentVersion = null

// Só utentes guardam sessões (a base de dados também o exige)
const userId = auth.profile?.id
const canSave = auth.profile?.role === 'utente'

async function persist(session) {
    const { error: err } = await supabase.from('game_sessions').insert(session)
    return err
}

async function flushPending() {
    if (!canSave) return
    const list = loadPending(userId)
    if (!list.length) return
    const rest = []
    for (const s of list) {
        const err = await persist(s)
        if (err && !err.code) rest.push(s) // só repete falhas de rede
    }
    savePending(userId, rest)
}

// O Unity chama isto (via LogioxBridge.jslib) no fim de cada jogo
async function handleSession(raw) {
    if (!canSave) return
    let session
    try {
        session = normalizeSession(raw)
    } catch (e) {
        console.warn('Sessão ignorada:', e.message)
        return
    }
    if (currentVersion) session.game_version = currentVersion.id
    const err = await persist(session)
    if (err && !err.code) {
        savePending(userId, [...loadPending(userId), session])
    } else if (err) {
        console.warn('Sessão rejeitada pelo servidor:', err.message)
    }
}

onMounted(() => {
    window.logioxSaveSession = handleSession
    flushPending()
    iniciarUnity()
})

async function iniciarUnity() {
    try {
        // Lista de versões (sem cache, para apanhar sempre a mais recente)
        const resp = await fetch(MANIFEST_URL, { cache: 'no-store' })
        if (!resp.ok) throw new Error('Não foi possível obter a lista de versões do jogo.')
        const manifest = await resp.json()

        const requested = auth.profile?.role === 'utente' ? '' : props.requestedVersion
        currentVersion = resolveVersion(manifest, requested)
    } catch (e) {
        error.value = e.message || String(e)
        loading.value = false
        return
    }

    const { loaderUrl, config } = buildConfig(currentVersion)

    // Garantir que o Canvas tem um ID
    canvas.value.id = 'unity-canvas'

    unityScript = document.createElement('script')
    unityScript.src = loaderUrl

    unityScript.onload = async () => {
        try {
            unityInstance = await window.createUnityInstance(
                canvas.value,
                config,
                (value) => {
                    progress.value = Math.round(value * 100)
                }
            )

            loading.value = false

        } catch (err) {
            console.error('Erro ao iniciar Unity:', err)

            error.value = err.message || String(err)
            loading.value = false
        }
    }

    unityScript.onerror = () => {
        error.value = 'Erro ao carregar o Loader da Unity.'
        loading.value = false
    }

    document.body.appendChild(unityScript)
}

onBeforeUnmount(async () => {
    delete window.logioxSaveSession

    if (unityInstance) {
        await unityInstance.Quit()
        unityInstance = null
    }

    if (unityScript) {
        unityScript.remove()
    }
})
</script>

<template>
    <div class="unity-container">

        <canvas
            id="unity-canvas"
            ref="canvas"
            class="unity-canvas"
            tabindex="-1"
        ></canvas>

        <div v-if="loading" class="unity-loading">
            <img src="/logo.png" alt="" width="92" height="92" />
            <h2>Logiox</h2>
            <p>A carregar o jogo...</p>

            <div class="lx-progress" role="progressbar" :aria-valuenow="progress" aria-valuemin="0" aria-valuemax="100">
                <i :style="{ width: progress + '%' }"></i>
            </div>

            <p>{{ progress }}%</p>
        </div>

        <div v-if="error" class="unity-error">
            <h3>Erro ao iniciar o jogo</h3>
            <p>{{ error }}</p>
        </div>

    </div>
</template>
