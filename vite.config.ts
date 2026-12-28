import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'
import { devApi } from './dev-api.ts'
import { APP_NAME } from './src/config.ts'

export default defineConfig(async ({ mode }) => ({
  plugins: [
    react(),
    // Phones only offer the microphone on https, even at home.
    mode === 'phone' && (await import('@vitejs/plugin-basic-ssl')).default(),
    devApi(),
    {
      name: 'app-name',
      transformIndexHtml: (html: string) => html.replaceAll('%APP_NAME%', APP_NAME),
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: APP_NAME,
        short_name: APP_NAME,
        description: 'Say your day out loud and see it organised.',
        lang: 'en',
        display: 'standalone',
        start_url: '/',
        background_color: '#151117',
        theme_color: '#151117',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,webp}'],
        navigateFallbackDenylist: [/^\/api\//],
        // What to do when a reminder arrives.
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    env: { TZ: 'America/Sao_Paulo' },
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    restoreMocks: true,
  },
}))
