import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cross-origin isolation headers let the multi-threaded (SharedArrayBuffer)
// Stockfish build run. They are harmless for the single-threaded fallback.
const coiHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [react()],
  server: { headers: coiHeaders },
  preview: { headers: coiHeaders },
  // Stockfish ships its own .wasm; don't let Vite try to bundle the worker glue.
  optimizeDeps: { exclude: ['stockfish'] },
})
