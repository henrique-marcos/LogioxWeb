import { createApp } from 'vue'

import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'

import 'vuetify/styles'
import '@mdi/font/css/materialdesignicons.css'
import './style.css'

import App from './App.vue'
import router from './router'

// Tema claro fixo (cores da Logiox). Os campos de formulário ficam com o estilo da marca
const vuetify = createVuetify({
    components,
    directives,
    icons: {
        defaultSet: 'mdi'
    },
    theme: {
        defaultTheme: 'light',
        themes: {
            light: {
                dark: false,
                colors: {
                    background: '#F5F6FA',
                    surface: '#FFFFFF',
                    primary: '#4F46E5',
                    error: '#B42318',
                    success: '#15803D',
                    warning: '#B45309',
                    info: '#1D4ED8'
                }
            }
        }
    },
    defaults: {
        VTextField: { variant: 'outlined', density: 'comfortable', color: 'primary' },
        VTextarea: { variant: 'outlined', density: 'comfortable', color: 'primary' },
        VSelect: { variant: 'outlined', density: 'comfortable', color: 'primary' }
    }
})

createApp(App)
    .use(router)
    .use(vuetify)
    .mount('#app')
