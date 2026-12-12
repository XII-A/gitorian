import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

export function requireDesktopBuild(root) {
    for (const file of ['out/main/index.js', 'out/preload/index.cjs', 'out/renderer/index.html']) {
        if (!existsSync(join(root, file))) throw new Error(`Missing ${file}. Run pnpm build first.`)
    }
}

export function smokeEnvironment() {
    const env = { ...process.env }
    // Launch a desktop app even from a Node-based host. Don't inherit an active profile or provider secrets.
    delete env.ELECTRON_RUN_AS_NODE
    delete env.ELECTRON_RENDERER_URL
    delete env.GITORIAN_DEV_PROFILE
    delete env.GITORIAN_SMOKE_PROFILE
    delete env.GITORIAN_VERIFY_STATE
    delete env.GITORIAN_VERIFY_OUTPUT
    delete env.INSPECTOR_TABS_ONLY
    delete env.NOTION_CLIENT_SECRET
    delete env.NOTION_STATE_SECRET
    return env
}

// Bound startup as well as the journey. A failure before Electron is ready can leave a native dialog open.
export function enforceDeadline(child, timeout, report) {
    const timer = setTimeout(() => {
        if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
        report.timedOut = true
        console.error(`Electron exceeded its ${timeout / 1000}s process deadline`)
        try {
            if (process.platform === 'win32')
                execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
            else child.kill('SIGKILL')
        } catch (error) {
            report.terminationError = String(error)
            child.kill('SIGKILL')
        }
    }, timeout)
    child.once('error', () => clearTimeout(timer))
    child.once('close', () => clearTimeout(timer))
}
