import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// API target bisa dioverride: VITE_API_TARGET=http://127.0.0.1:8010 pnpm dev
const apiTarget = process.env.VITE_API_TARGET ?? 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: apiTarget, changeOrigin: true },
      '/sanctum': { target: apiTarget, changeOrigin: true },
      '/storage': { target: apiTarget, changeOrigin: true },
    },
  },
})
