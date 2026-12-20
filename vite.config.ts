import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the same production build can be served from a domain root
// (Vercel, custom domain) or a sub-path (GitHub Pages project site).
// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
})
