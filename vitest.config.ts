import { defineConfig } from 'vite'

export default defineConfig({
  test: {
    fileParallelism: false // Disables parallel execution of test files to avoid DB conflicts
  }
})
