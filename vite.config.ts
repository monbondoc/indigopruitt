/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
  },
  test: {
    // Node by default (the parser tests need no DOM); the component smoke test
    // opts into jsdom with a docblock.
    environment: 'node',
    // The default forks pool never gets a jsdom worker up on Windows — it just
    // times out. Threads start it fine.
    pool: 'threads',
    testTimeout: 15_000,
    env: {
      VITE_SUPABASE_URL: 'https://test.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    },
  },
})
