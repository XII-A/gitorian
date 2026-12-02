import { inject } from 'vitest'
import { pathToFileURL } from 'node:url'

export function sourceWorkerUrl() {
    return pathToFileURL(inject('databaseWorkerFile'))
}
