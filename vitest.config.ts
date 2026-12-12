import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { normalizePath } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'
import { bundleNodeEntry } from './tests/bundle-node-entry'

const workerAdapter = normalizePath(resolve('src/main/database/source-worker.ts'))

export default defineConfig({
    server: {
        watch: {
            ignored: [
                '**/.ai-docs/**',
                '**/.reference/**',
                '**/out/**',
                '**/dist/**',
                '**/release/**',
                '**/release-assets/**'
            ]
        }
    },
    plugins: [
        {
            name: 'test-database-worker',
            // Bundle once, only if a test imports SQLite. Track the native worker's imports in watch mode.
            async load(id) {
                if (id !== workerAdapter) return
                const file = await bundleNodeEntry('src/main/database-worker.ts', (path) => this.addWatchFile(path))
                return `export const sourceWorkerUrl = () => new URL(${JSON.stringify(pathToFileURL(file).href)})`
            }
        }
    ],
    test: {
        include: ['tests/**/*.test.ts'],
        pool: 'threads',
        // Leave capacity for native SQLite workers and Git subprocesses.
        maxWorkers: Math.min(4, Math.ceil(availableParallelism() / 2)),
        env: { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
        deps: { optimizer: { ssr: { enabled: true, include: ['effect', 'msw', 'msw/node'] } } },
        forceRerunTriggers: [...configDefaults.forceRerunTriggers, '**/resources/migrations/**']
    }
})
