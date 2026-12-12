import { journalFixtureBackup } from './seed-journal.mjs'
import { finishSmoke } from './smoke-exit.mjs'
import { tsImport } from 'tsx/esm/api'
import { isDeepStrictEqual } from 'node:util'
import { app, ipcMain } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import { writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Session } from 'node:inspector'

async function run() {
    const label = process.env.WRITING_PROFILE_LABEL
    const output = process.env.WRITING_PROFILE_OUTPUT
    const directory = process.env.GITORIAN_SMOKE_PROFILE
    if (!output || !directory) throw Error('Use pnpm smoke:writing or pnpm smoke:writing:release')
    const assertPerformance = process.env.WRITING_PROFILE_ASSERT === '1'
    app.setPath('userData', directory)
    app.commandLine.appendSwitch('disable-renderer-backgrounding')
    setTimeout(() => {
        console.error('Writing profile timed out')
        finishSmoke(false)
    }, 100000).unref()
    const { writingFixture } = await tsImport('./workspace-writing-fixture.ts', import.meta.url)
    const { JournalDatabase } = await tsImport('../src/main/journal-database.ts', import.meta.url)
    const { state: fixture, images, activityCount, entryCount, branchCount } = await writingFixture()
    const fixtureBytes = Buffer.byteLength(JSON.stringify(fixture))
    // A second worker writes real changes to the disposable journal while the compiled app is running.
    const background = await JournalDatabase.open(join(directory, 'journal.sqlite'))
    await background.restore(journalFixtureBackup(fixture, images))
    const churn = process.env.WRITING_CHURN !== '0'
    const activityChurn = process.env.WRITING_ACTIVITY_CHURN !== '0'
    const commands = []
    const week = fixture.drafts[0].week
    const sqliteExecs = []
    const nativeExec = DatabaseSync.prototype.exec
    DatabaseSync.prototype.exec = function (sql) {
        const start = performance.now()
        try {
            nativeExec.call(this, sql)
        } finally {
            sqliteExecs.push({ sql: sql.slice(0, 100), start, duration: performance.now() - start })
        }
    }
    const original = ipcMain.handle.bind(ipcMain)
    ipcMain.handle = (channel, listener) =>
        original(channel, async (...args) => {
            const start = performance.now()
            const result = await listener(...args)
            if (['journal:command', 'journal:updates'].includes(channel))
                commands.push({
                    channel,
                    type: channel === 'journal:updates' ? args[1]?.command?.type : args[1]?.type,
                    start,
                    duration: performance.now() - start,
                    replyBytes: result?.stateUpdates ? Buffer.byteLength(JSON.stringify(result)) : undefined,
                    version: result?.state?.snapshotVersion ?? result?.stateUpdates?.values?.snapshotVersion,
                    records: result?.stateUpdates
                        ? Object.fromEntries(
                              Object.entries(result.stateUpdates.records).map(([key, value]) => [
                                  key,
                                  { upsert: value.upsert.length, remove: value.remove.length }
                              ])
                          )
                        : undefined
                })
            return result
        })
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const rendererURL = new URL(process.env.ELECTRON_RENDERER_URL)
    rendererURL.search = `?workspace=true&week=${week}`
    process.env.ELECTRON_RENDERER_URL = rendererURL.href
    app.once('browser-window-created', (_, win) => {
        let offset = 0
        const key = `git:${fixture.repositories[0].id}`
        void background.saveCheckpoint(key, { status: 'running', offset }).catch(fail)
        const churnTimer = setInterval(() => {
            if (churn) {
                if (activityChurn)
                    void background
                        .applyAcquisitionBatch({
                            activities: [{ ...fixture.activities[0], description: `Background update ${Date.now()}` }]
                        })
                        .catch(fail)
                void background.saveCheckpoint(key, { status: 'running', offset: ++offset }).catch(fail)
            }
        }, 2000)
        win.show = () => win.hide()
        win.setContentSize(1560, 1000)
        win.webContents.setBackgroundThrottling(false)
        win.webContents.on('console-message', (event) => {
            if (event.level === 'error') console.error(event.message)
        })
        win.webContents.once('did-finish-load', async () => {
            try {
                const js = (source) => win.webContents.executeJavaScript(source)
                // Above 500 rows the final activity page replaces the first page with virtual lists.
                const row =
                    activityCount > 500 ? '.ws-activity [data-virtual-count] .ws-activity-row' : '.ws-activity-row'
                await js(`(async () => {
                    const ready = () => document.querySelector('.tiptap') &&
                        (!${activityCount} || document.querySelector(${JSON.stringify(row)}))
                    if (!ready()) await new Promise((resolve,reject) => {
                        const observer = new MutationObserver(() => {
                            if (!ready()) return
                            clearTimeout(timeout)
                            observer.disconnect()
                            resolve()
                        })
                        const timeout = setTimeout(() => {
                            observer.disconnect()
                            reject(new Error('The writing workspace and activity list did not load'))
                        }, 15000)
                        observer.observe(document.body, {childList:true,subtree:true})
                    })
                    await document.fonts.ready
                    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
                })()`)
                const setup = await js(
                    `({toggles:document.querySelectorAll('[data-type="toggleContent"]').length,development:!!document.querySelector('script[src="/@vite/client"]')})`
                )
                if (setup.toggles !== 10 || setup.development !== (rendererURL.protocol !== 'file:'))
                    throw Error('Expected the ten-toggle fixture in the requested renderer build')
                win.webContents.debugger.attach('1.3')
                const cdp = (method, params = {}) => win.webContents.debugger.sendCommand(method, params)
                const rows = [],
                    heartbeats = [],
                    mainTicks = [],
                    pending = []
                let phase = 'setup'
                win.webContents.debugger.on('message', (_, method, params) => {
                    if (method !== 'Runtime.bindingCalled' || params.name !== '__writingAck') return
                    const value = JSON.parse(params.payload)
                    if (value.kind === 'heartbeat') heartbeats.push({ hostAt: performance.now(), ...value })
                    else if (value.kind === 'key') {
                        const row = pending.shift()
                        if (row) Object.assign(row, { ackAt: performance.now(), rendererAt: value.at })
                    }
                })
                await cdp('Runtime.addBinding', { name: '__writingAck' })
                await js(
                    `window.__devWriting={longTasks:[],phase:'setup'};new PerformanceObserver(list=>window.__devWriting.longTasks.push(...list.getEntries().map(e=>({start:e.startTime,duration:e.duration,phase:window.__devWriting.phase})))).observe({type:'longtask'});setInterval(()=>window.__writingAck(JSON.stringify({kind:'heartbeat',at:performance.now()})),20);document.addEventListener('beforeinput',e=>{if(e.target.closest('.tiptap'))window.__writingAck(JSON.stringify({kind:'key',at:performance.now()}))},true)`
                )
                await cdp('Profiler.enable')
                await cdp('Profiler.start')
                await cdp('Performance.enable')
                const mainProfiler = new Session()
                mainProfiler.connect()
                const mainPost = (method) =>
                    new Promise((resolve, reject) =>
                        mainProfiler.post(method, (error, result) => {
                            if (error) reject(error)
                            else resolve(result)
                        })
                    )
                await mainPost('Profiler.enable')
                await mainPost('Profiler.start')
                const metrics = await cdp('Performance.getMetrics')
                const mainTimer = setInterval(() => mainTicks.push(performance.now()), 20)
                const setPhase = async (name) => {
                    phase = name
                    await js(`window.__devWriting.phase=${JSON.stringify(name)}`)
                }
                const locate = async (toggle) =>
                    js(
                        `(()=>{const block=document.querySelector(${JSON.stringify(toggle ? '.tiptap [data-type="toggleContent"] > p' : '.tiptap > p')});const editor=document.querySelector('.tiptap');editor.focus();const range=document.createRange();range.selectNodeContents(block);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);block.scrollIntoView({block:'nearest'})})()`
                    )
                const burst = async (count, interval) => {
                    const start = performance.now()
                    const promises = []
                    for (let i = 0; i < count; i++) {
                        const scheduledAt = start + i * interval
                        await pause(Math.max(0, scheduledAt - performance.now()))
                        const row = { phase, index: rows.length, scheduledAt, sentAt: performance.now() }
                        rows.push(row)
                        pending.push(row)
                        promises.push(
                            cdp('Input.insertText', { text: String.fromCharCode(97 + (i % 26)) }).then(() => {
                                row.completedAt = performance.now()
                            })
                        )
                    }
                    await Promise.all(promises)
                }
                for (const toggle of [false, true]) {
                    await locate(toggle)
                    await setPhase(toggle ? 'toggle-burst' : 'paragraph-burst')
                    await burst(180, 45)
                    for (let i = 0; i < 5; i++) {
                        await setPhase(toggle ? 'toggle-idle' : 'paragraph-idle')
                        await pause(1350)
                        await setPhase(toggle ? 'toggle-resume' : 'paragraph-resume')
                        await burst(12, 45)
                    }
                }
                clearInterval(mainTimer)
                clearInterval(churnTimer)
                await pause(1300)
                await background.close()
                const { profile } = await cdp('Profiler.stop')
                writeFileSync(join(output, 'renderer.cpuprofile'), JSON.stringify(profile))
                const mainProfile = await mainPost('Profiler.stop')
                writeFileSync(join(output, 'main.cpuprofile'), JSON.stringify(mainProfile.profile))
                mainProfiler.disconnect()
                const renderer = await js('window.__devWriting')
                const navigationStart =
                    metrics.metrics.find((metric) => metric.name === 'NavigationStart').value * 1000000
                const frames = new Map(profile.nodes.map((node) => [node.id, node.callFrame]))
                let sampleAt = profile.startTime
                const classifiedTasks = renderer.longTasks.map((task) => ({
                    ...task,
                    gcMs: 0,
                    totalSampleMs: 0,
                    classification: 'app-or-native'
                }))
                for (let index = 0; index < profile.samples.length; index++) {
                    sampleAt = Number(sampleAt) + Number(profile.timeDeltas[index])
                    const at = (sampleAt - navigationStart) / 1000
                    for (const task of classifiedTasks) {
                        if (at < task.start || at >= Number(task.start) + Number(task.duration)) continue
                        const ms = profile.timeDeltas[index] / 1000
                        task.totalSampleMs = Number(task.totalSampleMs) + ms
                        if (frames.get(profile.samples[index]).functionName === '(garbage collector)')
                            task.gcMs = Number(task.gcMs) + ms
                    }
                }
                for (const task of classifiedTasks)
                    if (task.totalSampleMs > 0 && task.gcMs / task.totalSampleMs >= 0.8) task.classification = 'gc'
                const editorJSON = await js(`document.querySelector('.tiptap').editor.getJSON()`)
                const verifyDb = new DatabaseSync(join(directory, 'journal.sqlite'), { readOnly: true })
                const saved = verifyDb.prepare('SELECT body FROM drafts WHERE id=?').get(fixture.drafts[0].id)
                verifyDb.close()
                const savedMatchesEditor = !!saved && isDeepStrictEqual(JSON.parse(saved.body), editorJSON)
                const stats = (values) => {
                    const sorted = values.filter(Number.isFinite).sort((a, b) => a - b)
                    return {
                        n: sorted.length,
                        p50: sorted[Math.floor(sorted.length * 0.5)],
                        p95: sorted[Math.floor(sorted.length * 0.95)],
                        p99: sorted[Math.floor(sorted.length * 0.99)],
                        max: sorted.at(-1)
                    }
                }
                const phases = {}
                for (const row of rows) (phases[row.phase] ??= []).push(row)
                const phaseStats = Object.fromEntries(
                    Object.entries(phases).map(([name, rs]) => [
                        name,
                        {
                            scheduledToAck: stats(rs.map((r) => r.ackAt - r.scheduledAt)),
                            dispatchToAck: stats(rs.map((r) => r.ackAt - r.sentAt)),
                            dispatchToCompletion: stats(rs.map((r) => r.completedAt - r.sentAt)),
                            hostSchedulingDelay: stats(rs.map((r) => r.sentAt - r.scheduledAt))
                        }
                    ])
                )
                const gaps = (values) => values.slice(1).map((value, i) => value - values[i])
                const mainTransactionExecs = sqliteExecs.filter(
                    (row) => row.start >= mainTicks[0] && ['BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK'].includes(row.sql)
                )
                const headerAtmosphere = await js(`(() => {
                const sky = document.querySelector('.header-atmosphere')
                const canvas = sky?.querySelector('canvas')
                return { renderer: sky?.dataset.renderer, phase: sky?.dataset.phase,
                    width: canvas?.width, height: canvas?.height, visible: !document.hidden }
            })()`)
                const summary = {
                    headerAtmosphere,
                    label,
                    setup,
                    churn,
                    activityChurn,
                    savedMatchesEditor,
                    fixtureBytes,
                    entries: entryCount,
                    activities: activityCount,
                    branchCount,
                    phaseStats,
                    mainTransactionExecs,
                    updateRequests: commands.filter((command) => command.channel === 'journal:updates').length,
                    patchReplyBytes: stats(commands.map((command) => command.replyBytes)),
                    mainCommandMs: stats(commands.map((command) => command.duration)),
                    mainDraftMs: stats(
                        commands.filter((command) => command.type === 'draft').map((command) => command.duration)
                    ),
                    rendererHeartbeatGaps: stats(gaps(heartbeats.map((h) => h.at))),
                    mainHeartbeatGaps: stats(gaps(mainTicks)),
                    longTasks: classifiedTasks
                }
                writeFileSync(
                    join(output, 'writing.json'),
                    JSON.stringify({ ...summary, rows, heartbeats, mainTicks, commands, sqliteExecs, metrics }, null, 2)
                )
                console.info(
                    JSON.stringify({
                        label,
                        savedMatchesEditor,
                        acknowledged: rows.length - pending.length,
                        p95: Object.fromEntries(
                            Object.entries(phaseStats).map(([name, stats]) => [name, stats.dispatchToAck.p95])
                        ),
                        longTasks: classifiedTasks,
                        mainTransactions: mainTransactionExecs.length
                    })
                )
                if (
                    assertPerformance &&
                    (!savedMatchesEditor ||
                        rows.some((row) => !Number.isFinite(row.ackAt)) ||
                        Object.values(phaseStats).some((value) => value.dispatchToAck.p95 >= 33) ||
                        classifiedTasks.some((task) => task.classification !== 'gc') ||
                        mainTransactionExecs.length)
                )
                    throw Error(
                        'Writing guard failed: saved body, key acknowledgements, p95 input latency, application long tasks or main-thread SQL transaction regression'
                    )
                // Close the polling renderer before the main process seals its journal queue.
                win.once('closed', () => finishSmoke(true))
                win.close()
            } catch (error) {
                fail(error)
            }
        })
    })
    await import(pathToFileURL(resolve('out/main/index.js')).href)
}
function fail(error) {
    console.error(error, error.cause ?? '')
    finishSmoke(false)
}
await run().catch(fail)
