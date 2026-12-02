import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

export function sourceWorkerUrl(base: string) {
    const require = createRequire(base)
    const loader = pathToFileURL(require.resolve('tsx/esm/api').replace(/index\.cjs$/, 'index.mjs')).href
    const source = new URL('./database-worker.ts', base).href
    return new URL(
        `data:text/javascript,${encodeURIComponent(`import {tsImport} from ${JSON.stringify(loader)};await tsImport(${JSON.stringify(source)},import.meta.url);`)}`
    )
}
