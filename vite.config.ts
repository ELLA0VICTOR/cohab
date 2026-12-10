import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { cohab } from './server/cohab.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), cohab()],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
})
