import { configDefaults, defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts'],
        // Native SQLite workers and Git subprocesses share the host with Vitest workers.
        maxWorkers: 2,
        env: { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
        deps: { optimizer: { ssr: { enabled: true, include: ['effect', 'msw', 'msw/node'] } } },
        globalSetup: './tests/prepare-worker.ts',
        alias: { './source-worker': fileURLToPath(new URL('./tests/source-worker.ts', import.meta.url)) },
        forceRerunTriggers: [
            ...configDefaults.forceRerunTriggers,
            '**/src/main/database-worker.ts',
            '**/src/main/database/**'
        ]
    }
})
