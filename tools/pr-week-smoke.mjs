import { app, BrowserWindow } from 'electron'
import { tsImport } from 'tsx/esm/api'
import { seedJournal } from './seed-journal.mjs'
import { seedWindowedProfile } from './seed-windowed-profile.mjs'
import { pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { writeFileSync } from 'node:fs'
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
// An unrelated commit at the exact same instant must leave the date-only row anonymous.
state.activities[2].date = pr.changeRequest.commitDates[0]
state.activities = [pr, commit, old, mergeOnly, opening, historical, ...state.activities.slice(2, 7)]
state.diffs = {}
await seedJournal(profile, state)
// This journal already covers the fixture week. Loading it should never acquire missing folders.
const { JournalDatabase } = await tsImport('../src/main/journal-database.ts', import.meta.url)
const { gitConfiguration } = await tsImport('../src/shared/activity-history.ts', import.meta.url)
const database = await JournalDatabase.open(join(profile, 'journal.sqlite'))
try {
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
                assert.notEqual(await js(`getComputedStyle(${expr}).backgroundColor`), 'rgba(0, 0, 0, 0)')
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
        try {
            const entry = new URL(win.webContents.getURL())
            entry.searchParams.set('week', week)
            await win.loadURL(entry.href)
            await wait(row(title))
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
            win.setMinimumSize(300, 400)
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
                if (name === '320') assert.equal(box.viewport, 320)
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
                assert.equal(await js("document.querySelectorAll('[data-week-start] .pr-week-caption').length"), 1)
                if (activity.id === historical.id) await captureBoundary('hub')
                else await shot(name)
            }
            const interactions = []
            const captureInteractions = async (surface) => {
                const wc = win.webContents
                await js("document.querySelector('.pr-week').scrollIntoView({block:'center',behavior:'instant'})")
                await pause(300)
                const crop = await js(`(() => {
                    const r = document.querySelector('.pr-week').getBoundingClientRect()
                    return { x: Math.floor(r.left - 12), y: Math.floor(r.top - 44),
                        width: Math.ceil(r.width + 24), height: 460 }
                })()`)
                const move = async (selector) => {
                    const point = await js(`(() => {
                        const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
                        return {x:Math.round(r.right - 16), y:Math.round(r.y + r.height / 2)}
                    })()`)
                    wc.sendInputEvent({ type: 'mouseMove', ...point })
                    await wait(`(${el(selector)}).matches(':hover')`)
                    return point
                }
                const save = async (state, selector) => {
                    await pause(140)
                    const name = String(surface) + '-' + String(state) + '.png'
                    const observed = await js(`(() => {
                        const e = document.querySelector(${JSON.stringify(selector)})
                        return { hover:e.matches(':hover'), focus:e.matches(':focus-visible'), pressed:e.matches(':active'),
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
                await save('hover-local', local)
                const point = await move(remote)
                const hover = await save('hover-external', remote)
                assert.notEqual(hover.background, idle.background)
                wc.sendInputEvent({ type: 'mouseDown', button: 'left', clickCount: 1, ...point })
                await wait(`(${el(remote)}).matches(':active')`)
                const pressed = await save('press-external', remote)
                assert.notEqual(pressed.background, hover.background)
                wc.sendInputEvent({ type: 'mouseUp', button: 'left', clickCount: 1, ...point })
                const milestone = '.pr-week [data-kind=merged] .pr-week-row'
                await move(milestone)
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
                await inspectSize(surface, [320, 850], 1, '320')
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
                if (surface === 'workspace') await inspectSize(surface, [320, 850], 1, '320')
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
                        return innerWidth === 320 && top >= 0 && bottom <= innerHeight
                    })()`)
                    )
                    await shot('workspace-narrow-commit')
                    win.setContentSize(...originalSize)
                    await click(el('[aria-label="Pop out diff"]'))
                    await wait(el('.ws-detached-status'))
                    const popup = BrowserWindow.getAllWindows().find((window) => window !== win)
                    assert.ok(popup)
                    const closed = new Promise((resolve) => popup.once('closed', resolve))
                    win.focus()
                    await click(row(title))
                    await inspectSize(surface, [320, 850], 1, '320')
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
            entry.search = new URLSearchParams({ reference: 'activity', id: pr.id }).toString()
            await win.loadURL(entry.href)
            await wait(el('.hub-detail-lifecycle'))
            assert.equal(await js(el('.pr-week')), null)
            await shot('reference-no-week')
            writeFileSync(
                join(output, 'journey.json'),
                JSON.stringify(
                    {
                        week,
                        passed: true,
                        timezone: state.settings.timezone,
                        interactions,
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
            app.exit(1)
        }
    })
})
await import(pathToFileURL(resolve('out/main/index.js')).href)
