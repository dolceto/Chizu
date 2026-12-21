import { boundaryVersion } from './src/boundaries'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.endsWith('/src/regions.json')) return 'regions'
          if (id.includes('/react-day-picker/') || id.includes('/date-fns/')) return
          if (id.includes('/node_modules/') && id.endsWith('.js')) return 'vendor'
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'Chizu · 나의 여행 지도첩',
        short_name: 'Chizu',
        description: '다녀온 동네를 색칠하고 그날의 기억을 찾아보세요.',
        lang: 'ko',
        theme_color: '#FFFAEF',
        background_color: '#FFFAEF',
        display: 'standalone',
        icons: [192, 512].map((size) => ({
          src: '/icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      workbox: {
        globPatterns: [
          '**/*.{css,js,html,svg,woff2,png,wasm}',
          'maps/' + boundaryVersion + '/KR.json',
          'maps/' + boundaryVersion + '/JP.json',
          'sample.csv',
        ],
        maximumFileSizeToCacheInBytes: 3000000,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            urlPattern: /\/lookup\/[^/]+\/(?:KR|JP)-\d{2}\.json$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'chizu-lookup-' + boundaryVersion,
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/maps\/[^/]+\/(?:KR|JP)-\d{2}\.json$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'chizu-maps-' + boundaryVersion,
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
})
