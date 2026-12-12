import { spawn, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { mkdirSync } from 'node:fs'

const require = createRequire(import.meta.url)
const profile = process.env.GITORIAN_DEV_PROFILE ?? join(process.cwd(), '.ai-docs', 'development-profile')
mkdirSync(profile, { recursive: true })
const children = new Set()
let stopping = false
function stop(code = 0) {
    if (stopping) return
    stopping = true
    for (const child of children) {
        if (!child.pid) continue
        try {
            if (process.platform === 'win32')
                execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
                    windowsHide: true,
                    stdio: 'ignore'
                })
            else process.kill(-child.pid, 'SIGTERM')
        } catch {
            /* A child can exit before its sibling is terminated. */
        }
    }
    process.exitCode = code
}
function launch(args, extraEnv = {}, stdio = 'inherit') {
    const env = { ...process.env, ...extraEnv }
    delete env.ELECTRON_RUN_AS_NODE
    if (extraEnv.GITORIAN_DEV_PROFILE) {
        delete env.NOTION_CLIENT_SECRET
        delete env.NOTION_STATE_SECRET
    }
    const child = spawn(process.execPath, args, {
        env,
        stdio,
        windowsHide: true,
        detached: process.platform !== 'win32'
    })
    children.add(child)
    child.once('error', (error) => {
        console.error(error.message)
        stop(1)
    })
    child.once('exit', (code) => {
        children.delete(child)
        stop(code ?? 1)
    })
    return child
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop())
const oauth = launch(
    ['--env-file-if-exists=services/notion-oauth/.env.local', '--import', 'tsx', 'services/notion-oauth/src/dev.ts'],
    {},
    ['inherit', 'inherit', 'inherit', 'ipc']
)
const startupTimeout = setTimeout(() => {
    if (stopping) return
    console.error('Timed out after 30 seconds waiting for the local Notion OAuth module to listen.')
    stop(1)
}, 30000).unref()
oauth.once('close', () => clearTimeout(startupTimeout))
oauth.once('message', (origin) => {
    clearTimeout(startupTimeout)
    if (stopping) return
    try {
        launch(
            [
                join(dirname(require.resolve('electron-vite/package.json')), 'bin/electron-vite.js'),
                'dev',
                '--watch',
                ...process.argv.slice(2)
            ],
            { GITORIAN_NOTION_OAUTH_ORIGIN: origin, GITORIAN_DEV_PROFILE: profile }
        )
    } catch (error) {
        console.error(error instanceof Error ? error.message : String(error))
        stop(1)
    }
})
