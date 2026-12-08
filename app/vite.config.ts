import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const isVitest = Boolean(process.env.VITEST)

/** Version shown in Settings: the build time in Kuwait, e.g. "2026.12.08-1352". */
const APP_VERSION = (() => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return `${p.year}.${p.month}.${p.day}-${p.hour}${p.minute}`
})()

// https://vite.dev/config/
export default defineConfig({
  base: '/hesba/',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  build: {
    rolldownOptions: {
      output: {
        // Split stable vendor code from app code (better caching across app updates).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    // The PWA plugin only matters for dev/build; keep it out of unit tests.
    !isVitest &&
      VitePWA({
        // 'prompt': a new version waits until the user taps "Update now" (src/ui/update), never
        // reloading under someone typing an expense. We register the worker ourselves.
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'icons/apple-touch-icon-180.png', 'icons/favicon-32.png'],
        manifest: {
          name: 'Hesba',
          short_name: 'حسبة',
          description: 'تقسيم مصاريف الرحلات المشتركة بالتساوي',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#ff5e7a',
          background_color: '#17110f',
          display: 'standalone',
          orientation: 'portrait',
          start_url: './',
          scope: './',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Precache the app shell and the bundled IBM Plex Sans Arabic files (Arabic + Latin subsets,
          // woff2) so it works offline. Other subsets (Cyrillic...) are never needed for our text.
          globPatterns: [
            '**/*.{js,css,html,png,ico,svg,webmanifest}',
            '**/ibm-plex-sans-arabic-{arabic,latin,latin-ext}-*.woff2',
          ],
          navigateFallback: 'index.html',
          // /hesba/spike/ is a separate static page, never the app shell.
          navigateFallbackDenylist: [/\/spike\//],
        },
      }),
  ],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
})
