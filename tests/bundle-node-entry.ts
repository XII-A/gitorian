import { build } from 'esbuild'
import { resolve } from 'node:path'

/** Native workers and child processes run outside Vitest's TypeScript module loader. */
export async function bundleNodeEntry(entry: string) {
    const result = await build({
        entryPoints: [entry],
        bundle: true,
        external: ['sharp'],
        platform: 'node',
        target: 'node24',
        format: 'cjs',
        outdir: 'node_modules/.cache/gitorian-tests',
        entryNames: '[name]-[hash]',
        outExtension: { '.js': '.cjs' },
        metafile: true
    })
    return resolve(Object.keys(result.metafile.outputs)[0])
}
