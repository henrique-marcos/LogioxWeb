<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import { supabase } from '../lib/supabase'
import { auth, homeFor } from '../stores/auth'
import { formatDuration, deltaPercent, trendOf, initials, avatarColor } from '../lib/format'
import { gameLabel } from '../lib/games'

const route = useRoute()
const router = useRouter()

// Instituição: /instituicao/utentes/:id  |  Utente: /relatorio (o próprio)
const utenteId = computed(() => route.params.id || auth.profile.id)
const isOwn = computed(() => !route.params.id)

const days = ref(30)
const nome = ref('')
const report = ref(null)
const loading = ref(false)
const error = ref('')

const periodos = [
    { label: '7 dias', value: 7 },
    { label: '30 dias', value: 30 },
    { label: '90 dias', value: 90 }
]

const jogos = computed(() =>
    (report.value?.games ?? []).map((g) => {
        const delta = deltaPercent(g.avg_score, g.prev_avg_score)
        return { ...g, label: gameLabel(g.game_key), delta, trend: trendOf(delta) }
    })
)

const melhoraram = computed(() => jogos.value.filter((g) => g.trend === 'up'))
const pioraram = computed(() => jogos.value.filter((g) => g.trend === 'down'))

const maxDia = computed(() => Math.max(1, ...(report.value?.daily ?? []).map((d) => d.seconds ?? 0)))

const tendencia = {
    up: { cls: 'lx-chip--ok', icon: 'mdi-trending-up', text: 'Melhorou' },
    down: { cls: 'lx-chip--warn', icon: 'mdi-trending-down', text: 'Desceu' },
    stable: { cls: 'lx-chip--off', icon: 'mdi-trending-neutral', text: 'Estável' },
    new: { cls: 'lx-chip--info', icon: 'mdi-star-outline', text: 'Novo' }
}

function dia(v) {
    return new Date(v + 'T00:00:00').toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' })
}

async function carregarNome() {
    if (isOwn.value) {
        nome.value = auth.profile.full_name
        return
    }
    const { data } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', utenteId.value)
        .maybeSingle()
    nome.value = data?.full_name ?? ''
}

async function carregar() {
    loading.value = true
    error.value = ''
    const { data, error: err } = await supabase.rpc('utente_report', {
        p_utente_id: utenteId.value,
        p_days: days.value
    })
    if (err) error.value = 'Não foi possível carregar o relatório.'
    else report.value = data
    loading.value = false
}

function voltar() {
    router.push(isOwn.value ? { name: 'jogo' } : homeFor(auth.profile.role))
}

watch(days, carregar)
onMounted(async () => {
    await carregarNome()
    await carregar()
})
</script>

<template>
    <AppShell
        :title="isOwn ? 'O meu relatório' : 'Relatório do utente'"
        subtitle="Resumo dos jogos e evolução em relação ao período anterior."
    >
        <template #actions>
            <button type="button" class="lx-btn lx-btn--ghost" @click="voltar">
                <span class="mdi mdi-arrow-left" aria-hidden="true"></span>
                Voltar
            </button>
            <div class="lx-seg" role="group" aria-label="Período">
                <button
                    v-for="p in periodos"
                    :key="p.value"
                    type="button"
                    :aria-pressed="days === p.value"
                    @click="days = p.value"
                >
                    {{ p.label }}
                </button>
            </div>
        </template>

        <div class="lx-card" style="margin-bottom: 24px">
            <div class="lx-card__body">
                <div class="lx-person">
                    <span class="lx-avatar lx-avatar--lg" :style="{ '--av': avatarColor(nome) }">{{ initials(nome) }}</span>
                    <div>
                        <div class="lx-person__name" style="font-size: 20px">{{ nome || '—' }}</div>
                        <div class="lx-sub">Últimos {{ days }} dias, comparados com os {{ days }} anteriores</div>
                    </div>
                </div>
            </div>
        </div>

        <div v-if="error" class="lx-alert lx-alert--error" role="alert">
            <span class="mdi mdi-alert-circle-outline" aria-hidden="true"></span>
            {{ error }}
        </div>
        <div v-if="loading" class="lx-loading" style="margin-bottom: 16px"></div>

        <template v-if="report">
            <div class="lx-stats">
                <div class="lx-card lx-stat" style="--accent: #4f46e5">
                    <div class="lx-stat__top">
                        <span class="lx-stat__label">Jogos jogados</span>
                        <span class="lx-stat__icon mdi mdi-gamepad-variant-outline" aria-hidden="true"></span>
                    </div>
                    <div class="lx-stat__value">{{ report.totals.sessions }}</div>
                </div>
                <div class="lx-card lx-stat" style="--accent: #0b7f7c">
                    <div class="lx-stat__top">
                        <span class="lx-stat__label">Tempo de jogo</span>
                        <span class="lx-stat__icon mdi mdi-timer-outline" aria-hidden="true"></span>
                    </div>
                    <div class="lx-stat__value">{{ formatDuration(report.totals.seconds) }}</div>
                </div>
                <div class="lx-card lx-stat" style="--accent: #c2410c">
                    <div class="lx-stat__top">
                        <span class="lx-stat__label">Dias com atividade</span>
                        <span class="lx-stat__icon mdi mdi-calendar-check-outline" aria-hidden="true"></span>
                    </div>
                    <div class="lx-stat__value">{{ report.totals.active_days }}</div>
                    <div class="lx-stat__hint">em {{ report.period_days }} dias</div>
                </div>
            </div>

            <div v-if="report.totals.sessions === 0" class="lx-card lx-empty">
                <img src="/logo.png" alt="" />
                <h3>Ainda não há jogos neste período</h3>
                <p>Quando houver sessões registadas, o resumo aparece aqui.</p>
            </div>

            <template v-else>
                <div class="lx-insights">
                    <div v-if="melhoraram.length" class="lx-card lx-insight lx-insight--up">
                        <span class="mdi mdi-trending-up" aria-hidden="true"></span>
                        <div>
                            <h3>O que melhorou</h3>
                            <p><strong>{{ melhoraram.map((g) => g.label).join(', ') }}</strong></p>
                        </div>
                    </div>
                    <div v-if="pioraram.length" class="lx-card lx-insight lx-insight--down">
                        <span class="mdi mdi-trending-down" aria-hidden="true"></span>
                        <div>
                            <h3>Pontuação mais baixa</h3>
                            <p><strong>{{ pioraram.map((g) => g.label).join(', ') }}</strong></p>
                        </div>
                    </div>
                    <div v-if="!melhoraram.length && !pioraram.length" class="lx-card lx-insight lx-insight--flat">
                        <span class="mdi mdi-trending-neutral" aria-hidden="true"></span>
                        <div>
                            <h3>Desempenho estável</h3>
                            <p>Sem variações relevantes em relação aos {{ report.period_days }} dias anteriores.</p>
                        </div>
                    </div>
                </div>

                <div class="lx-card" style="margin-bottom: 24px">
                    <div class="lx-card__head">
                        <div>
                            <h2>Por jogo</h2>
                            <p>Variações inferiores a 5% são consideradas estáveis.</p>
                        </div>
                    </div>
                    <div class="lx-table-wrap">
                        <table class="lx-table">
                            <thead>
                                <tr>
                                    <th>Jogo</th>
                                    <th>Sessões</th>
                                    <th>Tempo</th>
                                    <th>Pontuação média</th>
                                    <th>Melhor</th>
                                    <th>Precisão</th>
                                    <th>Evolução</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="g in jogos" :key="g.game_key">
                                    <td><span class="lx-person__name">{{ g.label }}</span></td>
                                    <td class="is-num">{{ g.sessions }}</td>
                                    <td>{{ formatDuration(g.seconds) }}</td>
                                    <td class="is-num">
                                        {{ g.avg_score ?? '—' }}
                                        <div v-if="g.prev_avg_score != null" class="lx-sub">antes: {{ g.prev_avg_score }}</div>
                                    </td>
                                    <td class="is-num">{{ g.best_score ?? '—' }}</td>
                                    <td class="is-num">
                                        {{ g.accuracy != null ? g.accuracy + '%' : '—' }}
                                        <div v-if="g.prev_accuracy != null" class="lx-sub">antes: {{ g.prev_accuracy }}%</div>
                                    </td>
                                    <td>
                                        <span class="lx-chip" :class="tendencia[g.trend].cls">
                                            <span class="mdi" :class="tendencia[g.trend].icon" aria-hidden="true"></span>
                                            {{ tendencia[g.trend].text }}
                                            <template v-if="g.delta != null && g.trend !== 'stable'">
                                                {{ g.delta > 0 ? '+' : '' }}{{ g.delta }}%
                                            </template>
                                        </span>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div v-if="report.daily.length" class="lx-card">
                    <div class="lx-card__head">
                        <div>
                            <h2>Atividade diária</h2>
                            <p>Tempo de jogo por dia.</p>
                        </div>
                    </div>
                    <div class="lx-card__body">
                        <div class="lx-bars">
                            <div
                                v-for="d in report.daily"
                                :key="d.day"
                                class="lx-bar"
                                :title="`${dia(d.day)}: ${d.sessions} jogos, ${formatDuration(d.seconds)}`"
                            >
                                <i :style="{ height: Math.max(6, (d.seconds / maxDia) * 110) + 'px' }"></i>
                                <span>{{ dia(d.day) }}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </template>
    </AppShell>
</template>
