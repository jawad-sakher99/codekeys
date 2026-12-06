/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // one .env for the whole repo (root), Vite exposes only VITE_* vars to the browser
  envDir: '..',
  // fixed port so CORS_ORIGINS stays right; 5173 is often taken by other Vite apps
  server: { port: 5175, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
