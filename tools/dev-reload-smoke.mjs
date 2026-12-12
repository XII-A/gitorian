// Exercise shared command changes through the real development runner and Electron IPC.
// Temporary source, builds, and user data stay isolated from the running app.
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { spawn, execFileSync } from 'node:child_process'
import { resolve, join, sep } from 'node:path'

const root = resolve('.')
await mkdir(join(root, '.ai-docs'), { recursive: true })
const fixture = await mkdtemp(join(root, '.ai-docs', 'dev-reload-'))
const modelPath = join(fixture, 'model.ts')
const entry = join(fixture, 'out/main/main.js')
let child
let closed
let output = ''
try {
    await writeFile(
        modelPath,
        "import { z } from 'zod'\nexport const commandSchema = z.object({type:z.literal('state')})"
    )
    await writeFile(join(fixture, 'index.html'), '<!doctype html><html><body>IPC reload fixture</body></html>')
    await writeFile(
        join(fixture, 'preload.ts'),
        `import { contextBridge, ipcRenderer } from 'electron';contextBridge.exposeInMainWorld('journal', {invoke: input=>ipcRenderer.invoke('journal:command',input)})`
    )
    await writeFile(
        join(fixture, 'main.ts'),
        `
        import { app, BrowserWindow, ipcMain } from 'electron'
        import { join } from 'node:path'
        import { fileURLToPath } from 'node:url'
        import { commandSchema } from './model'
        const directory=fileURLToPath(new URL('.',import.meta.url))
        app.setPath('userData',${JSON.stringify(join(fixture, 'user-data'))})
        app.whenReady().then(async()=>{
            ipcMain.handle('journal:command',(_,input)=>commandSchema.safeParse(input).success)
            const window=new BrowserWindow({show:false,webPreferences:{preload:join(directory,'../preload/index.cjs'),sandbox:true,contextIsolation:true}})
            await window.loadFile(${JSON.stringify(join(fixture, 'index.html'))})
            const accepted=await window.webContents.executeJavaScript("window.journal.invoke({type:'addRepositories'})")
            console.log('[DEV-RELOAD] '+(accepted?'accepted':'rejected-old-schema'))
        })
    `
    )
    await writeFile(
        join(fixture, 'electron.vite.config.mjs'),
        `
        import {defineConfig} from 'electron-vite'
        export default defineConfig({
            main:{build:{externalizeDeps:true,outDir:${JSON.stringify(join(fixture, 'out/main'))},rollupOptions:{input:${JSON.stringify(join(fixture, 'main.ts'))}}}},
            preload:{build:{externalizeDeps:true,outDir:${JSON.stringify(join(fixture, 'out/preload'))},rollupOptions:{input:${JSON.stringify(join(fixture, 'preload.ts'))},output:{format:'cjs',entryFileNames:'index.cjs'}}}}
        })
    `
    )
    child = spawn(
        process.execPath,
        ['tools/dev.mjs', '--config', join(fixture, 'electron.vite.config.mjs'), '--entry', entry],
        {
            cwd: root,
            env: {
                ...process.env,
                GITORIAN_DEV_PROFILE: join(fixture, 'user-data'),
                NOTION_OAUTH_PORT: '0',
                NOTION_OAUTH_ORIGIN: 'http://localhost:0',
                NOTION_CLIENT_ID: '',
                NOTION_CLIENT_SECRET: '',
                NOTION_STATE_SECRET: ''
            },
            windowsHide: true,
            stdio: ['ignore', 'pipe', 'pipe']
        }
    )
    closed = once(child, 'close')
    child.stderr.on('data', (chunk) => {
        output += String(chunk)
    })
    const lines = createInterface({ input: child.stdout, signal: AbortSignal.timeout(30000) })
    let changed = false
    let accepted = false
    for await (const line of lines) {
        output += line + '\n'
        if (line.includes('[DEV-RELOAD] rejected-old-schema') && !changed) {
            changed = true
            await writeFile(modelPath, "export { commandSchema } from '../../src/shared/model'")
        } else if (line.includes('[DEV-RELOAD] accepted')) {
            if (!changed) throw new Error('The old schema accepted folder import')
            accepted = true
            break
        }
    }
    if (!accepted)
        throw new Error(`Dev runner stopped or timed out waiting for ${changed ? 'reload' : 'initial rejection'}`)
    console.info('PASS: changing the shared schema restarts the backend and folder import is accepted.')
} catch (error) {
    console.error(error.message)
    console.error(output.slice(-1500))
    process.exitCode = 1
} finally {
    if (child?.pid !== undefined && child.exitCode === null && child.signalCode === null) {
        try {
            if (process.platform === 'win32')
                execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
                    windowsHide: true,
                    stdio: 'ignore'
                })
            else child.kill('SIGTERM')
        } catch {
            // The fixture process may already have exited.
        }
        await closed
    }
    const target = resolve(fixture)
    if (!target.startsWith(resolve(root, '.ai-docs') + sep) || !target.includes('dev-reload-')) {
        console.error('Unsafe fixture cleanup path')
        process.exitCode = 1
    } else await rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
}
