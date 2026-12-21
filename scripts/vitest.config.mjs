// Release-script tests live outside the packages' vitest include patterns.
// Run them with: pnpm vitest run --config scripts/vitest.config.mjs
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: fileURLToPath(new URL('../', import.meta.url)),
  test: {
    include: ['scripts/**/*.test.mjs'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000
  }
})
