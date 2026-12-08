<script setup>
import { ref, watch } from 'vue'
import { manageUsers } from '../lib/supabase'
import { generatePassword } from '../lib/format'

const props = defineProps({
    modelValue: { type: Boolean, default: false },
    target: { type: Object, default: null } // { id, username, name }
})
const emit = defineEmits(['update:modelValue', 'done'])

const password = ref('')
const saving = ref(false)
const error = ref('')

watch(
    () => props.modelValue,
    (open) => {
        if (open) {
            password.value = generatePassword()
            error.value = ''
        }
    }
)

async function guardar() {
    saving.value = true
    error.value = ''
    try {
        await manageUsers('reset_password', {
            target_id: props.target.id,
            password: password.value
        })
        emit('done', { username: props.target.username, password: password.value })
        emit('update:modelValue', false)
    } catch (e) {
        error.value = e.message
    } finally {
        saving.value = false
    }
}
</script>

<template>
    <v-dialog
        :model-value="modelValue"
        max-width="460"
        @update:model-value="emit('update:modelValue', $event)"
    >
        <div v-if="target" class="lx-dialog">
            <div class="lx-dialog__head">
                <h2>Nova palavra-passe</h2>
                <p>Para <strong>{{ target.name }}</strong></p>
            </div>
            <div class="lx-dialog__body">
                <v-text-field
                    v-model="password"
                    label="Nova palavra-passe"
                    append-inner-icon="mdi-refresh"
                    autocomplete="off"
                    @click:append-inner="password = generatePassword()"
                />
                <div v-if="error" class="lx-alert lx-alert--error" role="alert">
                    <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
                    {{ error }}
                </div>
            </div>
            <div class="lx-dialog__foot">
                <button type="button" class="lx-btn lx-btn--ghost" @click="emit('update:modelValue', false)">
                    Cancelar
                </button>
                <button type="button" class="lx-btn lx-btn--primary" :disabled="saving" @click="guardar">
                    {{ saving ? 'A guardar...' : 'Guardar' }}
                </button>
            </div>
        </div>
    </v-dialog>
</template>
