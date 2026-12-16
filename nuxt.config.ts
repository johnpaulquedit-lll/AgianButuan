import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  modules: ['@pinia/nuxt', 'shadcn-nuxt'],
  css: ['~/assets/css/figma.css'],
  vite: { vueJsx: {}, plugins: [tailwindcss()] },
  runtimeConfig: { apiBase: 'https://agianbutuan.onrender.com/api', mockApi: false, public: { mockApi: false } },
  app: {
    head: {
      title: 'AgianButuan',
      meta: [{ name: 'description', content: 'Tourism disruption and booking coordination for Butuan City.' }],
      link: [{ rel: 'icon', type: 'image/png', href: '/agianbutuan-logo.png' }],
    },
  },
})
