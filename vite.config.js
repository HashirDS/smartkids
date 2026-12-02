import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // All environment variables (Vercel settings and .env files), not only the VITE_ ones.
  const env = loadEnv(mode, '.', '')
  return {
    plugins: [react()],
    define: {
      // One setting for the website and the API: SHOW_UNREVIEWED_CONTENT (see src/flags.js).
      'import.meta.env.VITE_SHOW_UNREVIEWED_CONTENT': JSON.stringify(
        env.SHOW_UNREVIEWED_CONTENT ?? env.VITE_SHOW_UNREVIEWED_CONTENT ?? ''
      ),
    },
    server: {
      proxy: {
        '/generate-poem': 'http://localhost:5000',
        '/generate-audio': 'http://localhost:5000'
      }
    }
  }
})
