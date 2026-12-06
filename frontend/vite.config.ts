/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '')
  return {
    plugins: [react(), tailwindcss()],
    // one .env for the whole repo (root), Vite exposes only VITE_* vars to the browser
    envDir: '..',
    server: {
      // fixed port; 5173 is often taken by other Vite apps
      port: 5175,
      strictPort: true,
      // the browser calls /api on this origin; Vite forwards it to FastAPI (Vercel rewrites do it in production)
      proxy: {
        '/api': {
          target: env.API_PROXY_TARGET || 'http://127.0.0.1:8000',
          rewrite: (path: string) => path.replace(/^\/api/, ''),
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
    },
  }
})
