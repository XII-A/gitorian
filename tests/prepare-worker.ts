import type { TestProject } from 'vitest/node'
import { bundleNodeEntry } from './bundle-node-entry'

declare module 'vitest' {
    interface ProvidedContext {
        databaseWorkerFile: string
    }
}

export default async function prepareWorker(project: TestProject) {
    const rebuild = async () =>
        project.provide('databaseWorkerFile', await bundleNodeEntry('src/main/database-worker.ts'))
    await rebuild()
    project.onTestsRerun(rebuild)
}
