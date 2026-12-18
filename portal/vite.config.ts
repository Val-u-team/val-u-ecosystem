import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo-blanco.webp', 'fonts/*.woff2'],
      manifest: {
        name: 'Ecosystem Val-u',
        short_name: 'Ecosystem Val-u',
        description: 'Ecosystem Val-u — La evolución de nuestro ambiente de trabajo',
        lang: 'es',
        theme_color: '#05539a',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
