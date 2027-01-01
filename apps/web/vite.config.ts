import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  base: './',
  build: {
    rolldownOptions: {
      input: {
        run: fileURLToPath(new URL('./index.html', import.meta.url)),
        maze: fileURLToPath(new URL('./maze/index.html', import.meta.url)),
      },
    },
  },
  // Keep the package's relative worker URLs intact when used from this repository.
  optimizeDeps: { exclude: ['switch'] },
})
