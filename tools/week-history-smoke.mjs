import { finishSmoke } from './smoke-exit.mjs'
import { app, dialog } from 'electron'
import { mkdirSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const directory = process.env.GITORIAN_SMOKE_PROFILE
const repositories = join(directory, 'repositories')
app.setPath('userData', directory)
const authored = new Date()
authored.setUTCDate(authored.getUTCDate() - 14)
authored.setUTCHours(12, 0, 0, 0)
for (let index = 0; index < 5; index++) {
    const path = join(repositories, `project-${index}`)
    mkdirSync(path, { recursive: true })
    for (const args of [
        ['init', '-b', 'main'],
        ['config', 'user.name', 'Smoke author'],
        ['config', 'user.email', 'smoke@example.com'],
        ['commit', '--allow-empty', '-m', `Earlier authored work ${index}`]
    ])
        execFileSync('git', args, {
            cwd: path,
            windowsHide: true,
            stdio: 'ignore',
            env: { ...process.env, GIT_AUTHOR_DATE: authored.toISOString() }
        })
}
dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [repositories] })
const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
let checking = false
app.on('browser-window-created', (_, window) => {
    window.show = () => window.hide()
    window.webContents.setBackgroundThrottling(false)
    window.webContents.once('did-finish-load', async () => {
        if (checking) return
        checking = true
        const evaluate = (expression) => window.webContents.executeJavaScript(expression)
        const waitFor = async (expression) => {
            for (let attempt = 0; attempt < 100; attempt++) {
                if (await evaluate(expression)) return
                await pause(100)
            }
            throw new Error(`Timed out: ${expression}`)
        }
        try {
            await waitFor(`!!document.querySelector('[aria-label="Dismiss setup"]')`)
            await evaluate(`document.querySelector('[aria-label="Dismiss setup"]').click()`)
            await waitFor(`!!document.querySelector('.hub-overview-panel')`)
            await evaluate(`(async()=>{
                const scan=(await window.journal.invoke({type:'addRepositories'})).repositoryScan;
                await window.journal.invoke({type:'importRepositories',scanId:scan.id,paths:scan.repositories.map(item=>item.path)});
            })()`)
            await waitFor(
                `(async()=> (await window.journal.invoke({type:'state'})).state.repositoryImport?.status==='done')()`
            )
            await evaluate(`document.querySelector('[aria-label="Refresh activity"]').click()`)
            await waitFor(`document.querySelector('.journal-notifications')?.textContent.includes('No activity found')`)
            const emptyToast = await evaluate(`document.querySelector('.journal-notifications').innerText`)
            await waitFor(`document.querySelector('.hub-quiet h1')?.textContent === 'A quiet week in Git'`)
            if (await evaluate(`!!document.querySelector('.hub-stats,.hub-thread-layout,.hub-period,.hub-footer')`))
                throw new Error('An empty week still shows the activity dashboard')
            if (await evaluate(`!!document.querySelector('[aria-label="Activity sources"]')`))
                throw new Error('Healthy sources button is visible')

            await evaluate(`document.querySelector('[aria-label^="Week:"]').click()`)
            await waitFor(`!!document.querySelector('[aria-label="Presets"]')`)
            const started = Date.now()
            await evaluate(
                `Array.from(document.querySelectorAll('[aria-label="Presets"] button')).find(button=>button.textContent==='2 weeks ago').click()`
            )
            await pause(100)
            await evaluate(
                `Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Apply').click()`
            )
            await waitFor(`document.querySelectorAll('.hub-activity').length===5`)
            if (await evaluate(`!!document.querySelector('.hub-quiet')`))
                throw new Error('Quiet week remained visible after loading earlier activity')
            const historicalWeekMs = Date.now() - started
            if (await evaluate(`!!document.querySelector('[aria-label="Activity sources"]')`))
                throw new Error('Cached history exposes healthy sources')

            // A missing folder now offers Locate folder. Keep the folder and cause a retryable Git failure.
            const original = join(repositories, 'project-0', '.git')
            const moved = join(repositories, 'project-0', '.git-offline')
            renameSync(original, moved)
            await evaluate(`document.querySelector('[aria-label="Refresh activity"]').click()`)
            await waitFor(`!!document.querySelector('[aria-label="Activity sources"]')`)
            await evaluate(`document.querySelector('[aria-label="Activity sources"]').click()`)
            await waitFor(
                `!!document.querySelector('[aria-label="Activity source progress"] article[data-kind="error"]')`
            )
            const oneFailed = await evaluate(`(() => {
                const rows = document.querySelectorAll('[aria-label="Activity source progress"] article[data-kind="error"]')
                return rows.length === 1 && rows[0].textContent.includes('project-0') && rows[0].textContent.includes('Retry')
            })()`)
            if (!oneFailed) throw new Error('Expected a retry action only on project-0')
            renameSync(moved, original)
            await evaluate(
                `Array.from(document.querySelectorAll('article[data-kind="error"] button')).find(button=>button.textContent==='Retry').click()`
            )
            await waitFor(`!!document.querySelector('[role="progressbar"][aria-valuenow="5"][aria-valuemax="5"]')`)
            await waitFor(
                `(async()=> Object.values((await window.journal.invoke({type:'state'})).state.acquisition).every(status=>status.status==='idle'))()`
            )
            await evaluate(`document.querySelector('[role="dialog"] [aria-label="Close dialog"]').click()`)
            await waitFor(
                `!document.querySelector('[role="dialog"]') && !document.querySelector('[aria-label="Activity sources"]')`
            )
            console.info(
                JSON.stringify({
                    emptyToast,
                    historicalWeekMs,
                    localRepositories: 5,
                    oneFailed,
                    retryRestoresAllSources: true
                })
            )
            finishSmoke(true)
        } catch (error) {
            console.error(error)
            console.error(
                await evaluate(`(async () => {
                const state = (await window.journal.invoke({type:'state'})).state
                return JSON.stringify({week:state.activityPage?.since, activities:state.activities.length,
                    repositories:state.repositories.map(r=>[r.name,r.trackingStart,r.emails]),
                    rows:document.querySelectorAll('.hub-activity').length, view:document.body.innerText.slice(0,750)})
            })()`)
            )
            finishSmoke(false)
        }
    })
})
setTimeout(() => {
    console.error('Week history smoke timed out')
    finishSmoke(false)
}, 45000).unref()
await import(pathToFileURL(resolve('out/main/index.js')).href)
