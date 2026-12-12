import { finishSmoke } from './smoke-exit.mjs'
import { app, BrowserWindow } from 'electron'
import { tsImport } from 'tsx/esm/api'
import { seedJournal } from './seed-journal.mjs'
import { seedWindowedProfile } from './seed-windowed-profile.mjs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'

const profile = join(process.env.GITORIAN_VERIFY_STATE, 'profile')
process.env.GITORIAN_DEV_PROFILE = profile
app.setPath('userData', profile)
seedWindowedProfile(profile)
const { sampleState } = await tsImport('../tests/workspace-fixture.ts', import.meta.url)
const week = '2026-10-12'
const state = sampleState(week)
state.settings.refreshMinutes = 0
const [commit, pr] = state.activities
const title = 'Keep uploads moving through reconnects'
const date = '2026-10-11T22:32:00Z'
Object.assign(commit, {
    title: 'Retry interrupted uploads after reconnect',
    date,
    branches: ['fix/reconnect'],
    author: 'Alex Morgan',
    changeRequestId: 'sample/pr/42'
})
Object.assign(pr, {
    id: 'fixture:queue:42',
    kind: 'change-request',
    title,
    author: 'Alex Morgan',
    date: '2026-10-16T14:10:00Z',
    sha: undefined,
    changeRequestId: 'sample/pr/42',
    url: 'https://github.com/gitorian-example/mobile-app/pull/42',
    description:
        'Resume interrupted uploads in order when the connection returns. Pending batches survive an app restart and retain their original queue position.',
    changeRequest: {
        status: 'merged',
        openedAt: '2026-09-28T08:20:00Z',
        mergedAt: '2026-10-16T14:10:00Z',
        commitDates: ['2026-10-14T11:48:00Z', '2026-10-08T12:00:00Z', date]
    }
})
const old = {
    ...pr,
    id: 'fixture:queue:37',
    title: 'Update upload status text',
    changeRequestId: 'sample/pr/37',
    url: pr.url.replace('42', '37'),
    date: '2026-10-16T09:00:00Z',
    changeRequest: { status: 'open', openedAt: '2026-09-21T09:00:00Z', commitDates: ['2026-10-16T09:00:00Z'] }
}
const mergeOnly = {
    ...pr,
    id: 'fixture:queue:38',
    title: 'Merge the queue cleanup',
    description: '',
    changeRequestId: 'sample/pr/38',
    url: pr.url.replace('42', '38'),
    changeRequest: {
        status: 'merged',
        openedAt: pr.changeRequest.openedAt,
        mergedAt: pr.changeRequest.mergedAt,
        commitDates: []
    }
}
const opening = {
    ...old,
    id: 'fixture:queue:39',
    title: 'Track paused uploads',
    changeRequestId: 'sample/pr/39',
    url: pr.url.replace('42', '39'),
    date: '2026-10-12T09:00:00Z',
    changeRequest: { status: 'open', openedAt: '2026-10-12T09:00:00Z', commitDates: [] }
}
const historical = {
    ...old,
    id: 'fixture:queue:40',
    title: 'Retire the upload fallback',
    changeRequestId: 'sample/pr/40',
    url: pr.url.replace('42', '40'),
    date: '2026-10-29T09:00:00Z',
    changeRequest: {
        status: 'closed',
        openedAt: '2025-12-30T10:00:00Z',
        closedAt: '2026-10-29T09:00:00Z',
        commitDates: ['2026-10-13T12:00:00Z', '2026-10-23T12:00:00Z']
    }
}
const repository = state.repositories[0]
repository.path = join(process.env.GITORIAN_VERIFY_STATE, 'mobile-app')
mkdirSync(repository.path)
const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }
const git = (args, env = gitEnv) =>
    execFileSync('git', args, { cwd: repository.path, env, encoding: 'utf8', windowsHide: true }).trim()
git(['init', '-q', '-b', 'main'])
const banner = {
    ...opening,
    id: 'fixture:banner:43',
    changeRequestId: 'sample/pr/43',
    url: pr.url.replace('42', '43'),
    title: 'Explain paused uploads in the offline banner',
    description: 'Show a recovery hint when an upload pauses.',
    branches: ['fix/offline-banner'],
    changeRequest: { status: 'open', openedAt: opening.date, commitDates: [] }
}
const makeCommit = (title, author, date, file, content, contextOnly) => {
    const identity = {
        ...gitEnv,
        GIT_AUTHOR_NAME: author.split('@')[0],
        GIT_AUTHOR_EMAIL: author,
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_NAME: 'Fixture',
        GIT_COMMITTER_EMAIL: 'fixture@example.test',
        GIT_COMMITTER_DATE: date
    }
    writeFileSync(join(repository.path, file), content)
    git(['add', '--', file])
    git(['commit', '-q', '-m', title], identity)
    const sha = git(['rev-parse', 'HEAD'])
    banner.changeRequest.commitDates.push(date)
    return {
        ...commit,
        id: `${repository.id}:commit:${sha}`,
        changeRequestId: banner.changeRequestId,
        branches: banner.branches,
        sha,
        url: `${repository.remote}/commit/${sha}`,
        author,
        date,
        title,
        description: title,
        files: [],
        filesLoaded: false,
        weeklyChangeSummary: undefined,
        contextOnly,
        localQualified: false
    }
}
const collaborator = makeCommit(
    'Explain why uploads are paused',
    'jules@users.noreply.github.com',
    '2026-10-14T12:10:00Z',
    'offline-banner.ts',
    'export const hint = "Reconnect to resume uploads."\n',
    true
)
const latest = makeCommit(
    'Cover reconnection in the banner test',
    'alex@example.com',
    '2026-10-22T09:15:00Z',
    'offline-banner.test.ts',
    'import { hint } from "./offline-banner"\nconsole.assert(hint.includes("Reconnect"))\n',
    false
)
banner.date = latest.date
// An unrelated commit at the exact same instant must leave the date-only row anonymous.
state.activities[2].date = pr.changeRequest.commitDates[0]
state.activities = [pr, commit, old, mergeOnly, opening, historical, banner, ...state.activities.slice(2, 7)]
state.diffs = {}
await seedJournal(profile, state)
// This journal already covers the fixture week. Loading it should never acquire missing folders.
const { JournalDatabase } = await tsImport('../src/main/journal-database.ts', import.meta.url)
const { gitConfiguration } = await tsImport('../src/shared/activity-history.ts', import.meta.url)
const database = await JournalDatabase.open(join(profile, 'journal.sqlite'))
try {
    await database.applyAcquisitionBatch({ activities: [collaborator, latest] })
    for (const repo of state.repositories) {
        await database.saveCheckpoint('git:' + String(repo.id), {
            status: 'idle',
            historySince: week,
            historyTimezone: state.settings.timezone,
            configuration: gitConfiguration(repo, { settings: state.settings, restoreId: database.generation })
        })
    }
} finally {
    await database.close()
}
const output = process.env.GITORIAN_VERIFY_OUTPUT
app.once('browser-window-created', (_, win) => {
    win.webContents.on('console-message', (event) => {
        if (event.level === 'error') console.error(event.message)
    })
    win.webContents.setBackgroundThrottling(false)
    win.webContents.once('did-finish-load', async () => {
        const js = (expr) => win.webContents.executeJavaScript(expr)
        const wait = async (expr) => {
            for (let i = 0; i < 160; i++) {
                if (await js('Boolean(' + String(expr) + ')')) return
                await pause(75)
            }
            throw Error('Missing ' + String(expr) + '\n' + String(await js('document.body.innerText.slice(0,1400)')))
        }
        const click = async (expr, nearEdge = false) => {
            await wait(expr)
            await js('(' + String(expr) + ').scrollIntoView({block:"center",behavior:"instant"})')
            await pause(100)
            const point = await js(
                '(()=>{const r=(' +
                    String(expr) +
                    `).getBoundingClientRect();return {x:Math.round(r.right-${nearEdge ? '8' : 'r.width/2'}),y:Math.round(r.y+r.height/2)}})()`
            )
            if (nearEdge) {
                win.webContents.sendInputEvent({ type: 'mouseMove', ...point })
                await wait(`(${expr}).matches(':hover')`)
                assert.equal(await js(`getComputedStyle(${expr}).cursor`), 'pointer')
                await wait(
                    "Number(getComputedStyle(document.querySelector('.pr-week .activity-hover-highlight')).opacity) > 0.99"
                )
            }
            win.webContents.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point })
            win.webContents.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point })

            await pause(300)
        }
        const row = (text) =>
            `[...document.querySelectorAll('.activity-row')].find(e=>e.innerText.includes(${JSON.stringify(text)}))`
        const el = (sel) => `document.querySelector(${JSON.stringify(sel)})`
        const shot = async (name) => {
            await pause(450)
            writeFileSync(join(output, String(name) + '.png'), (await win.webContents.capturePage()).toPNG())
        }
        const capturePanel = async (name, surface) => {
            const selector = surface === 'hub' ? '.hub-detail-dialog' : '.ws-inspector'
            const rect = await js(`(() => {
                const r = document.querySelector('${selector}').getBoundingClientRect()
                const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y))
                return { x, y, width: Math.min(innerWidth, Math.ceil(r.right)) - x, height: Math.min(innerHeight, Math.ceil(r.bottom)) - y }
            })()`)
            writeFileSync(join(output, String(name) + '.png'), (await win.webContents.capturePage(rect)).toPNG())
        }
        try {
            const entry = new URL(win.webContents.getURL())
            entry.searchParams.set('week', week)
            await win.loadURL(entry.href)
            await wait(row(title))
            // Deliver pending native scroll travel after the click, while the dialog takes focus.
            await js(`(${row(opening.title)}).addEventListener('click', event => {
                const viewport = event.currentTarget.closest('[role="region"]')
                window.hubOffsets = [viewport.scrollTop]
                const sample = () => {
                    if (viewport.scrollTop !== window.hubOffsets.at(-1)) window.hubOffsets.push(viewport.scrollTop)
                    window.hubFrame = requestAnimationFrame(sample)
                }
                requestAnimationFrame(() => {
                    viewport.scrollTo({top:0, behavior:'smooth'})
                    sample()
                })
            }, {once:true})`)
            await click(row(opening.title))
            await wait(el('.pr-week-hub'))
            await shot('hub-scrolled-pr')
            for (const type of ['keyDown', 'keyUp']) win.webContents.sendInputEvent({ type, keyCode: 'Escape' })
            await wait(
                `document.activeElement === (${row(opening.title)}) && !document.querySelector('.hub-detail-dialog')`
            )
            const hubOffsets = await js('cancelAnimationFrame(window.hubFrame); window.hubOffsets')
            assert.ok(hubOffsets[0] > 0 && hubOffsets.every((top) => top === hubOffsets[0]), JSON.stringify(hubOffsets))
            await click(row(title))
            // Deny fixture links before Chromium can dispatch them to the system browser.
            const requests = []
            win.webContents.setWindowOpenHandler(({ url }) => {
                requests.push(url)
                return { action: 'deny' }
            })
            const button = (label) =>
                `[...document.querySelectorAll('button')].find(e=>e.innerText===${JSON.stringify(label)})`
            const local = 'button.pr-week-row'
            const remote = 'a.pr-week-row'
            const viewportChecks = []
            const keyboardChecks = []
            const originalSize = win.getContentSize()
            const [minimumWidth] = win.getMinimumSize()
            win.webContents.debugger.attach('1.3')
            const send = (method, params) => win.webContents.debugger.sendCommand(method, params)
            await send('Emulation.setFocusEmulationEnabled', { enabled: true })
            const key = async (key, code, number, modifiers = 0) => {
                for (const type of ['rawKeyDown', 'keyUp'])
                    await send('Input.dispatchKeyEvent', {
                        type,
                        key,
                        code,
                        windowsVirtualKeyCode: number,
                        modifiers,
                        nativeVirtualKeyCode: number
                    })
                await pause(50)
            }
            const tabTo = async (selector) => {
                for (let n = 0; n < 100; n++) {
                    if (
                        await js(
                            `document.activeElement.matches(${JSON.stringify(selector)}) && document.activeElement.matches(':focus-visible')`
                        )
                    ) {
                        assert.notEqual(await js('getComputedStyle(document.activeElement).outlineStyle'), 'none')
                        return
                    }
                    await key('Tab', 'Tab', 9)
                }
                throw Error('Keyboard focus did not reach ' + String(selector))
            }
            const inspectSize = async (surface, size, zoom, name) => {
                win.setContentSize(...size)
                win.webContents.setZoomFactor(zoom)
                await pause(350)
                await js(
                    "document.querySelector('.pr-week').scrollIntoView({block:'start',behavior:'instant',container:'nearest'})"
                )
                await wait(
                    "document.querySelector('.pr-week').getBoundingClientRect().top >= 0 && document.querySelector('.pr-week').getBoundingClientRect().top < innerHeight - 44"
                )
                const box = await js(`(() => {
                    const section = document.querySelector('.pr-week')
                    const rect = section.getBoundingClientRect()
                    return { viewport: innerWidth, top: rect.top, height: innerHeight, left: rect.left, right: rect.right, width: rect.width,
                        overflow: section.scrollWidth - section.clientWidth,
                        rows: [...section.querySelectorAll('.pr-week-row')].map(e=>e.getBoundingClientRect().height) }
                })()`)
                assert.ok(
                    box.left >= -1 && box.right <= Number(box.viewport) + 1 && box.width > 0 && box.overflow <= 1,
                    JSON.stringify(box)
                )
                assert.ok(box.top >= 0 && box.top < box.height - 44, JSON.stringify(box))
                assert.ok(box.rows.every((h) => h >= 44))
                assert.ok(Math.abs(box.viewport - size[0] / zoom) <= 2, JSON.stringify(box))
                assert.equal(win.webContents.getZoomFactor(), zoom)
                viewportChecks.push({ surface, name, zoom, ...box })
                await shot(String(surface) + '-' + String(name))
            }
            const captureBoundary = async (surface) => {
                win.webContents.sendInputEvent({ type: 'mouseMove', x: 1, y: 1 })
                await js(
                    "document.querySelector('.pr-week').scrollIntoView({block:'center',behavior:'instant',container:'nearest'})"
                )
                await pause(180)
                const crop = await js(`(() => {
                    const r = document.querySelector('.pr-week').getBoundingClientRect()
                    return { x: Math.floor(r.x), y: Math.floor(r.y), width: Math.ceil(r.width), height: 360 }
                })()`)
                await shot(String(surface) + '-historical')
                writeFileSync(
                    join(output, String(surface) + '-boundary.png'),
                    (await win.webContents.capturePage(crop)).toPNG()
                )
            }
            const checkHub = async (activity, kinds, selectedDates, name) => {
                await click(el('.hub-detail-dialog [aria-label="Close dialog"]'))
                await click(row(activity.title))
                await wait(el('.pr-week-hub'))
                assert.deepEqual(
                    await js("[...document.querySelectorAll('.pr-week-list li')].map(e=>e.dataset.kind)"),
                    kinds
                )
                assert.deepEqual(
                    await js("[...document.querySelectorAll('.pr-week-list [data-week] time')].map(e=>e.innerText)"),
                    selectedDates
                )
                const startsInWeek = await js("document.querySelector('.pr-week-list li').hasAttribute('data-week')")
                assert.equal(
                    await js("document.querySelectorAll('[data-week-start] .pr-week-caption').length"),
                    startsInWeek ? 0 : 1
                )
                assert.equal(
                    await js("document.querySelector('.pr-week-heading').innerText.includes('Oct 12')"),
                    startsInWeek
                )
                if (activity.id === historical.id) await captureBoundary('hub')
                else await shot(name)
            }
            const interactions = []
            const glideChecks = []
            const move = async (selector) => {
                const point = await js(`(() => {
                    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
                    return {x:Math.round(r.right - 16), y:Math.round(r.y + r.height / 2)}
                })()`)
                win.webContents.sendInputEvent({ type: 'mouseMove', ...point })
                await wait(`(${el(selector)}).matches(':hover')`)
                return point
            }
            const traceGlide = async (surface, reduced = false) => {
                // Start sampling on the native pointer move so the first frame is retained.
                const idleBorder = await js(
                    "getComputedStyle(document.querySelector('a.pr-week-row .activity-row-node')).borderColor"
                )
                await js(`document.querySelector('a.pr-week-row').addEventListener('pointermove', () => {
                    window.glideFrames = new Promise(resolve => {
                        const pill = document.querySelector('.pr-week .activity-hover-highlight')
                        const target = document.querySelector('a.pr-week-row')
                        const node = target.querySelector('.activity-row-node')
                        const frames = []
                        const sample = () => {
                            const bounds = pill.getBoundingClientRect()
                            const offset = bounds.y - target.getBoundingClientRect().y
                            frames.push({offset, gap: node.getBoundingClientRect().top - bounds.bottom,
                                border: getComputedStyle(node).borderColor})
                            if (frames.length > 1 && Math.abs(offset) < 0.5 || frames.length >= 100) resolve(frames)
                            else requestAnimationFrame(sample)
                        }
                        requestAnimationFrame(sample)
                    })
                }, {once:true})`)
                const distance = await js(
                    `(${el(remote)}).getBoundingClientRect().y - (${el(local)}).getBoundingClientRect().y`
                )
                const point = await move(remote)
                const frames = await js('window.glideFrames')
                const offsets = frames.map((frame) => frame.offset)
                for (const frame of frames) {
                    if (frame.gap > 1) assert.equal(frame.border, idleBorder, JSON.stringify(frame))
                }
                assert.ok(Math.abs(offsets.at(-1)) < 0.5, JSON.stringify(offsets))
                const hasIntermediate = offsets.some((d) => Math.abs(d) > 1 && Math.abs(d) < distance - 1)
                assert.equal(hasIntermediate, !reduced, JSON.stringify(offsets))
                glideChecks.push({ surface, reduced, distance, offsets })
                return point
            }
            const captureInteractions = async (surface) => {
                const wc = win.webContents
                await js("document.querySelector('.pr-week').scrollIntoView({block:'center',behavior:'instant'})")
                await pause(300)
                const crop = await js(`(() => {
                    const r = document.querySelector('.pr-week').getBoundingClientRect()
                    return { x: Math.floor(r.left - 12), y: Math.floor(r.top - 44),
                        width: Math.ceil(r.width + 24), height: 460 }
                })()`)
                const save = async (state, selector) => {
                    await pause(140)
                    const name = String(surface) + '-' + String(state) + '.png'
                    const observed = await js(`(() => {
                        const e = document.querySelector(${JSON.stringify(selector)})
                        const pill = document.querySelector('.pr-week .activity-hover-highlight')
                        const probe = document.createElement('span')
                        probe.style.cssText = 'position:absolute;background:var(--surface-muted);border-radius:var(--radius-control)'
                        e.append(probe)
                        const fill = getComputedStyle(probe).backgroundColor
                        const radius = getComputedStyle(probe).borderRadius
                        probe.style.background = 'var(--surface' + ('${surface}' === 'hub' ? '-raised' : '') + ')'
                        const host = getComputedStyle(probe).backgroundColor
                        probe.remove()
                        return { hover:e.matches(':hover'), focus:e.matches(':focus-visible'), pressed:e.matches(':active'),
                            pillOpacity:Number(getComputedStyle(pill).opacity), fill, radius, host,
                            pillFill:getComputedStyle(pill).backgroundColor, pillRadius:getComputedStyle(pill).borderRadius,
                            nodeFill:getComputedStyle(e.querySelector('.activity-row-node')).backgroundColor,
                            background:getComputedStyle(e).backgroundColor, outline:getComputedStyle(e).outlineColor,
                            theme:document.documentElement.dataset.theme,
                            pairs: Object.fromEntries(['.activity-row-title','time','.pr-week-action'].map(selector=>{
                                const t=e.querySelector(selector)
                                if(!t) return [selector,null]
                                const rect=t.getBoundingClientRect()
                                const ctx=document.createElement('canvas').getContext('2d')
                                ctx.fillStyle=getComputedStyle(t).color
                                ctx.fillRect(0,0,1,1)
                                return [selector,{fg:Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3),
                                    rect:[rect.x,rect.y,rect.width,rect.height]}]
                            })) }
                    })()`)
                    writeFileSync(join(output, name), (await wc.capturePage(crop)).toPNG())
                    interactions.push({ name, crop, ...observed })
                    return observed
                }
                const heading = '.pr-week h3'
                await move(heading)
                const idle = await save('idle', local)
                assert.ok(!idle.hover && !idle.focus && !idle.pressed)
                await move(local)
                const localHover = await save('hover-local', local)
                assert.equal(localHover.pillOpacity, 1)
                assert.equal(localHover.pillFill, localHover.fill)
                assert.equal(localHover.pillRadius, localHover.radius)
                assert.equal(localHover.nodeFill, localHover.host)
                assert.equal(localHover.background, 'rgba(0, 0, 0, 0)')
                await capturePanel(String(surface) + '-lifecycle-hover', surface)
                const point = await traceGlide(surface)
                const hover = await save('hover-external', remote)
                assert.equal(hover.pillOpacity, 1)
                assert.equal(hover.background, idle.background)
                wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point })
                await wait(`(${el(remote)}).matches(':active')`)
                const pressed = await save('press-external', remote)
                assert.notEqual(pressed.background, hover.background)
                wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point })
                const milestone = '.pr-week [data-kind=merged] .pr-week-row'
                await move(milestone)
                await wait(
                    "Number(getComputedStyle(document.querySelector('.pr-week .activity-hover-highlight')).opacity) === 0"
                )
                const stationary = await save('hover-static', milestone)
                assert.equal(stationary.background, idle.background)
                await move(heading)
                for (const type of ['keyDown', 'keyUp'])
                    wc.sendInputEvent({ type, keyCode: 'Tab', modifiers: ['shift'] })
                await wait(`(${el(local)}).matches(':focus-visible')`)
                const focused = await save('focus-local', local)
                assert.notEqual(focused.outline, 'rgba(0, 0, 0, 0)')
            }
            const edgeCases = []
            const inspectBannerCommit = async (surface, captured, file) => {
                await wait(el('.pr-week-' + String(surface)))
                const buttons = await js("[...document.querySelectorAll('button.pr-week-row')].map(e => e.innerText)")
                assert.equal(buttons.length, 2)
                for (const [index, item] of [collaborator, latest].entries()) {
                    assert.ok(
                        buttons[index].includes(item.title) && buttons[index].includes(item.sha.slice(0, 7)),
                        buttons[index]
                    )
                }
                assert.deepEqual(await js("[...document.querySelectorAll('.pr-week-caption')].map(e => e.innerText)"), [
                    'Later activity'
                ])
                assert.match(await js(el('.pr-week-heading') + '.innerText'), /Oct 12.*18, 2026/)
                await js(
                    "document.querySelector('.pr-week').scrollIntoView({block:'center',behavior:'instant',container:'nearest'})"
                )
                await move('.pr-week-heading')
                await capturePanel(String(surface) + '-starts-in-week-later', surface)
                const externalBefore = requests.length
                await click(
                    `[...document.querySelectorAll('button.pr-week-row')].find(e => e.innerText.includes(${JSON.stringify(captured.title)}))`
                )
                const panel = surface === 'hub' ? '.hub-detail-dialog' : '.ws-inspector'
                await wait(
                    `(${el(panel)})?.innerText.includes(${JSON.stringify(file)}) && (${el(panel)}).innerText.includes('Commit message')`
                )
                assert.ok((await js(el(panel) + '.innerText')).includes(captured.sha.slice(0, 12)))
                assert.equal(requests.length, externalBefore)
                await capturePanel(String(surface) + '-native-commit', surface)
            }
            for (const surface of ['hub', 'workspace']) {
                await wait(el('.pr-week-' + surface))
                if (surface === 'workspace') {
                    assert.equal(await js(el('[role=tab][aria-selected=true]') + '.innerText'), 'Details')
                }
                assert.deepEqual(await js("[...document.querySelectorAll('.pr-week-list time')].map(e=>e.innerText)"), [
                    'Sep 28',
                    'Oct 12',
                    'Oct 14',
                    'Oct 16'
                ])
                assert.deepEqual(
                    await js("[...document.querySelectorAll('.hub-detail-section h3')].map(e=>e.innerText)"),
                    ['Description', 'Lifecycle', 'Changed files']
                )
                assert.match(await js(el('[data-week-start] .pr-week-caption') + '.innerText'), /Oct 12.*18, 2026/)
                assert.equal(await js("document.querySelectorAll('.pr-week-caption').length"), 1)
                assert.match(await js(el(local) + '.innerText'), /Retry interrupted uploads after reconnect/)
                assert.match(await js(el(local) + '.innerText'), /Alex Morgan/)
                assert.match(await js(el(remote) + '.innerText'), /Commit date recorded/)
                assert.equal(await js(el(remote) + '.href'), pr.url)
                assert.equal(
                    await js("document.querySelectorAll('.pr-week li:not([data-kind=commit]) :is(a,button)').length"),
                    0
                )
                assert.ok(!(await js("document.body.innerText.includes('sources need attention')")))
                assert.match(await js("getComputedStyle(document.querySelector('.pr-week code')).fontFamily"), /Mono/i)
                if (surface === 'workspace')
                    await js("document.querySelector('.pr-week').scrollIntoView({block:'nearest',behavior:'instant'})")
                await shot(surface + '-context')
                const selector = surface === 'hub' ? '.hub-detail-dialog' : '.ws-inspector'
                const rect = await js(
                    `(() => {const {x,y,width,height}=document.querySelector('${selector}').getBoundingClientRect(); return {x:Math.floor(x),y:Math.floor(y),width:Math.floor(width),height:Math.floor(height)}})()`
                )
                writeFileSync(
                    join(output, 'after-' + surface + '-crop.png'),
                    (await win.webContents.capturePage(rect)).toPNG()
                )
                await captureInteractions(surface)
                await send('Emulation.setEmulatedMedia', {
                    features: [
                        { name: 'prefers-color-scheme', value: 'light' },
                        { name: 'prefers-reduced-motion', value: 'reduce' }
                    ]
                })
                assert.ok(
                    await js(
                        "matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(prefers-color-scheme: light)').matches && document.documentElement.dataset.theme === 'dark'"
                    )
                )
                await inspectSize(surface, [minimumWidth, 850], 1, 'minimum')
                await inspectSize(surface, [1280, 900], 2, 'zoom-200')
                await send('Emulation.setEmulatedMedia', { features: [] })
                win.webContents.setZoomFactor(1)
                win.setContentSize(...originalSize)
                await pause(350)
                const rtlRoot = surface === 'hub' ? selector : '.pr-week-workspace'
                await js(`document.querySelector('${rtlRoot}').dir = 'rtl'`)
                const mirrored = await js(`(() => {
                    const event = document.querySelector('[data-week-start] .pr-week-row')
                    const node = event.querySelector('.activity-row-node').getBoundingClientRect()
                    const title = event.querySelector('.activity-row-title').getBoundingClientRect()
                    return node.left > title.right && event.scrollWidth === event.clientWidth
                })()`)
                assert.ok(mirrored)
                await shot(surface + '-rtl')
                await js(`document.querySelector('${rtlRoot}').removeAttribute('dir')`)
                const pointerRequests = requests.length
                await click(el(remote), true)
                assert.deepEqual(requests.slice(pointerRequests), [pr.url])
                await click(el(local), true)
                await wait(
                    "document.querySelector('.hub-detail-dialog, .ws-inspector')?.innerText.includes('Commit message')"
                )
                if (surface === 'hub') {
                    await click(el('.hub-detail-dialog [aria-label="Close dialog"]'))
                    await click(row(title))
                } else {
                    await click(row(title))
                    const relatedTab =
                        "[...document.querySelectorAll('[role=tab]')].find(e=>e.innerText.startsWith('Related'))"
                    assert.match(await js(relatedTab + '.innerText'), /Related\s*10$/)
                    await click(relatedTab)
                    await wait(el('.ws-related-list'))
                    await shot('workspace-related')
                    const relatedRow = (label) =>
                        `[...document.querySelectorAll('.ws-related-list button')].find(e=>e.innerText.includes(${JSON.stringify(label)}))`
                    await click(relatedRow(commit.title))
                    await wait(
                        "document.querySelector('.ws-inspector-title')?.innerText.includes('Retry interrupted uploads')"
                    )
                    await click(relatedTab)
                    await click(relatedRow(title))
                    await wait(el('.pr-week-workspace'))
                    assert.equal(await js(el('[role=tab][aria-selected=true]') + '.innerText'), 'Details')
                }
                // Tab through the inspector from its visible Details tab.
                if (surface === 'workspace') await click(el('.ws-inspector [role=tab][aria-selected=true]'))
                const accessibility = await send('Accessibility.getFullAXTree')
                for (const [role, label] of [
                    ['button', 'Open commit in Gitorian'],
                    ['link', 'View pull request on GitHub']
                ]) {
                    assert.ok(
                        accessibility.nodes.some(
                            (node) => node.role?.value === role && node.name?.value.includes(label)
                        )
                    )
                }
                await tabTo(local)
                await shot(surface + '-keyboard')
                await key('Tab', 'Tab', 9)
                await wait("document.activeElement.matches('a.pr-week-row:focus-visible')")
                const before = requests.length
                // Chromium activates a link on the native Return keypress.
                win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Return' })
                win.webContents.sendInputEvent({ type: 'char', keyCode: '\r' })
                win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Return' })
                await pause(180)
                assert.deepEqual(requests.slice(before), [pr.url])
                await key('Tab', 'Tab', 9, 8)
                await wait("document.activeElement.matches('button.pr-week-row:focus-visible')")
                if (surface === 'workspace') await inspectSize(surface, [minimumWidth, 850], 1, 'minimum')
                await key(' ', 'Space', 32)
                if (surface === 'hub') {
                    await wait("document.querySelector('.hub-detail-dialog')?.innerText.includes('Commit message')")
                    await checkHub(old, ['opened', 'commit'], ['Oct 16'], 'hub-dates-only')
                    assert.equal(await js(el(remote) + '.href'), old.url)
                    await click(el(remote), true)
                    assert.equal(requests.at(-1), old.url)
                    assert.match(await js(el(remote) + '.innerText'), /Commit date recorded/)
                    assert.equal(await js("document.querySelectorAll('.pr-week code').length"), 0)
                    await checkHub(mergeOnly, ['opened', 'merged'], ['Oct 16'], 'hub-merge-only')
                    assert.equal(await js(el('.hub-detail-dialog section[aria-label=Description]')), null)
                    await checkHub(opening, ['opened'], ['Oct 12'], 'hub-open-only')
                    await capturePanel('hub-all-in-week', 'hub')
                    await checkHub(banner, ['opened', 'commit', 'commit'], ['Oct 12', 'Oct 14'], 'hub-banner')
                    await inspectBannerCommit('hub', latest, 'offline-banner.test.ts')
                    await checkHub(historical, ['opened', 'commit', 'commit', 'closed'], ['Oct 13'], 'hub-historical')
                    assert.deepEqual(await js("[...document.querySelectorAll('.pr-week time')].map(e=>e.innerText)"), [
                        'Dec 30, 2025',
                        'Oct 13',
                        'Oct 23',
                        'Oct 29'
                    ])
                    assert.equal(
                        await js("document.querySelector('.pr-week li:last-child .pr-week-caption')?.textContent"),
                        undefined
                    )
                    assert.equal(
                        await js(
                            "[...document.querySelectorAll('.pr-week-caption')].filter(e=>e.textContent==='Later activity').length"
                        ),
                        1
                    )
                    edgeCases.push(
                        'dates-only',
                        'merge-only',
                        'opening inside selected week',
                        'later commit and closure'
                    )
                    await click(button('Open in workspace'))
                    await wait(el('.pr-week-workspace [data-week] time'))
                    assert.equal(await js(el('.pr-week-workspace [data-week] time') + '.innerText'), 'Oct 13')
                    await captureBoundary('workspace')
                    await wait(row(historical.title))
                    await click(button('Hub'))
                    await click(row(title))
                    await click(button('Open in workspace'))
                } else {
                    await wait(
                        "document.querySelector('.ws-inspector-title')?.innerText.includes('Retry interrupted uploads')"
                    )
                    assert.match(await js(el('.ws-inspector-tab-list') + '.innerText'), /Related/)
                    await wait("document.activeElement.matches('.ws-inspector-title')")
                    assert.ok(
                        await js(`(() => {
                        const {top, bottom} = document.activeElement.getBoundingClientRect()
                        return Math.abs(innerWidth - ${minimumWidth}) <= 2 && top >= 0 && bottom <= innerHeight
                    })()`)
                    )
                    await shot('workspace-minimum-commit')
                    win.setContentSize(...originalSize)
                    await click(el('[aria-label="Pop out diff"]'))
                    await wait(el('.ws-detached-status'))
                    const popup = BrowserWindow.getAllWindows().find((window) => window !== win)
                    assert.ok(popup)
                    const closed = new Promise((resolve) => popup.once('closed', resolve))
                    win.focus()
                    await click(row(title))
                    await inspectSize(surface, [minimumWidth, 850], 1, 'minimum')
                    await click(el('.ws-inspector [role=tab][aria-selected=true]'))
                    await tabTo(local)
                    await key(' ', 'Space', 32)
                    await Promise.race([closed, pause(5000)])
                    assert.ok(popup.isDestroyed())
                    await wait(
                        "!document.querySelector('.ws-detached-status') && document.activeElement.matches('.ws-inspector-title')"
                    )
                    await wait("document.activeElement.innerText.includes('Retry interrupted uploads')")
                    assert.ok(await js('document.activeElement.getBoundingClientRect().bottom <= innerHeight'))
                    win.setContentSize(...originalSize)
                }
                keyboardChecks.push({
                    surface,
                    commit: 'Space opened local details',
                    external: 'Pointer and Enter requested the provider request URL, denied in harness'
                })
            }
            await click(row(old.title))
            await wait("document.querySelector('.pr-week-workspace')?.innerText.includes('Commit date recorded')")
            assert.equal(await js(el(remote) + '.href'), old.url)
            assert.equal(await js("document.querySelectorAll('.pr-week code').length"), 0)
            await shot('workspace-dates-only')
            await click(row(mergeOnly.title))
            await wait("document.querySelector('.pr-week-workspace [data-week][data-kind=merged]')")
            assert.equal(await js("document.querySelectorAll('.pr-week-row').length"), 2)
            assert.equal(await js(el('.ws-details-content section[aria-label=Description]')), null)
            await shot('workspace-merge-only')
            await click(el('.activity-day-filter [role=combobox]'))
            await click("[...document.querySelectorAll('[role=option]')].find(e => e.innerText.trim() === 'All days')")
            await click(row(banner.title))
            await inspectBannerCommit('workspace', collaborator, 'offline-banner.ts')
            assert.equal(await js(el('.ws-inspector-footer')), null)
            assert.equal(await js(row(collaborator.title) + ' !== undefined'), false)
            entry.search = new URLSearchParams({ reference: 'activity', id: banner.id }).toString()
            await win.loadURL(entry.href)
            await wait(el('.hub-detail-lifecycle'))
            assert.equal(await js(el('.pr-week')), null)
            assert.ok((await js(el('.hub-detail-lifecycle') + '.innerText')).includes(latest.title))
            await shot('reference-no-week')
            await send('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
            })
            entry.search = new URLSearchParams({ week }).toString()
            await win.loadURL(entry.href)
            await click(row(title))
            await js(
                "document.querySelector('.pr-week').scrollIntoView({block:'center',behavior:'instant',container:'nearest'})"
            )
            await move(local)
            await wait(
                "Number(getComputedStyle(document.querySelector('.pr-week .activity-hover-highlight')).opacity) === 1"
            )
            await traceGlide('hub', true)
            const persisted = new DatabaseSync(join(profile, 'journal.sqlite'), { readOnly: true })
            try {
                const record = persisted
                    .prepare('SELECT journaled, filesLoaded FROM activities WHERE id = ?')
                    .get(collaborator.id)
                assert.equal(record.journaled, 0)
                assert.equal(record.filesLoaded, 1)
            } finally {
                persisted.close()
            }
            writeFileSync(
                join(output, 'journey.json'),
                JSON.stringify(
                    {
                        week,
                        passed: true,
                        timezone: state.settings.timezone,
                        interactions,
                        hubOffsets,
                        glideChecks,
                        capturedCommits: [collaborator, latest].map(({ sha, title, author, date, contextOnly }) => ({
                            sha,
                            title,
                            author,
                            date,
                            contextOnly
                        })),
                        viewportChecks,
                        keyboardChecks,
                        edgeCases,
                        rtlSurfaces: ['hub', 'workspace'],
                        localDates: ['Oct 12', 'Oct 14', 'Oct 16'],
                        providerRequestsDenied: requests,
                        relatedOnCommit: true,
                        datesOnly: true,
                        mergeOnly: true
                    },
                    null,
                    2
                )
            )
            app.quit()
        } catch (error) {
            console.error(error)
            finishSmoke(false)
        }
    })
})
await import(pathToFileURL(resolve('out/main/index.js')).href)
