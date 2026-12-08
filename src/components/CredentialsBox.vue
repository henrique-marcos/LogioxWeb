<script setup>
import { ref } from 'vue'

const props = defineProps({
    username: { type: String, required: true },
    password: { type: String, required: true },
    title: { type: String, default: 'Conta criada' }
})
const emit = defineEmits(['close'])
const copied = ref(false)

async function copiar() {
    const texto = `Utilizador: ${props.username}\nPalavra-passe: ${props.password}`
    try {
        await navigator.clipboard.writeText(texto)
        copied.value = true
        setTimeout(() => (copied.value = false), 2000)
    } catch {
        /* sem permissão de clipboard: o utilizador copia à mão */
    }
}
</script>

<template>
    <div class="lx-cred" role="status">
        <div class="lx-cred__head">
            <span class="mdi mdi-check-circle-outline" aria-hidden="true"></span>
            {{ title }}
            <button type="button" class="lx-btn lx-btn--icon" title="Fechar" aria-label="Fechar" @click="emit('close')">
                <span class="mdi mdi-close" aria-hidden="true"></span>
            </button>
        </div>
        <div class="lx-cred__grid">
            <div class="lx-cred__item">
                <small>Utilizador</small>
                <span class="lx-code">{{ username }}</span>
            </div>
            <div class="lx-cred__item">
                <small>Palavra-passe</small>
                <span class="lx-code">{{ password }}</span>
            </div>
        </div>
        <div class="lx-cred__foot">
            <button type="button" class="lx-btn lx-btn--ghost" @click="copiar">
                <span class="mdi" :class="copied ? 'mdi-check' : 'mdi-content-copy'" aria-hidden="true"></span>
                {{ copied ? 'Copiado' : 'Copiar dados' }}
            </button>
            Guarde estes dados agora: a palavra-passe não volta a ser mostrada.
        </div>
    </div>
</template>
