import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  // Keep the package's relative worker URLs intact when used from this repository.
  optimizeDeps: { exclude: ['switch'] },
})
