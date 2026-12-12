import { enforceDeadline, requireDesktopBuild, smokeEnvironment } from './smoke-environment.mjs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import electron from 'electron'

const [name, ...args] = process.argv.slice(2)
if (!['desktop', 'history-reader', 'week-history', 'acquisition', 'image', 'writing'].includes(name))
    throw new Error('Use a pnpm smoke script')

requireDesktopBuild(name === 'image' ? (process.env.IMAGE_SMOKE_APP ?? '.') : '.')
const env = smokeEnvironment()
const writing = name === 'writing'
let server
let scratch
async function removeProfile(profile) {
    const target = resolve(profile)
    if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith('gitorian-smoke-'))
        throw new Error('Unexpected smoke profile path')
    await rm(target, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
}
try {
    scratch = await mkdtemp(join(tmpdir(), 'gitorian-smoke-'))
    env.GITORIAN_SMOKE_PROFILE = scratch
    if (writing) {
        const dev = args.includes('--dev')
        const label =
            args.find((arg) => arg.startsWith('--label='))?.slice(8) ?? (dev ? 'dev-current' : 'release-current')
        if (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(label)) throw new Error('Invalid profile label')
        const evidence = resolve('.ai-docs', 'verification')
        await mkdir(evidence, { recursive: true })
        env.WRITING_PROFILE_OUTPUT = await mkdtemp(join(evidence, `writing-${label}-`))
        console.info(`Evidence: ${env.WRITING_PROFILE_OUTPUT}`)
        env.WRITING_PROFILE_LABEL = label
        env.WRITING_PROFILE_ASSERT = args.includes('--assert') ? '1' : '0'
        env.ELECTRON_RENDERER_URL = pathToFileURL(resolve('out/renderer/index.html')).href
        if (dev) {
            const { createServer } = await import('vite')
            const { default: react } = await import('@vitejs/plugin-react')
            server = await createServer({
                configFile: false,
                root: resolve('src/renderer'),
                plugins: [react()],
                server: { host: '127.0.0.1', port: 0 },
                clearScreen: false
            })
            await server.listen()
            env.ELECTRON_RENDERER_URL = server.resolvedUrls.local[0]
        }
    }
    const script = writing ? 'workspace-writing-electron' : `${name}-smoke`
    const child = spawn(electron, [resolve(`tools/${script}.mjs`)], { env, windowsHide: true, stdio: 'inherit' })
    const report = {}
    enforceDeadline(child, name === 'image' ? 135000 : 120000, report)
    const [code] = await once(child, 'close')
    process.exitCode = report.timedOut ? 1 : (code ?? 1)
} finally {
    await server?.close()
    if (scratch) await removeProfile(scratch)
}
