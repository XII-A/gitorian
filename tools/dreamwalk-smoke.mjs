import { app } from 'electron'
import { tsImport } from 'tsx/esm/api'
import assert from 'node:assert/strict'
import { appendFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { seedJournal } from './seed-journal.mjs'
import { seedWindowedProfile } from './seed-windowed-profile.mjs'

const output = process.env.GITORIAN_VERIFY_OUTPUT
const scratch = process.env.GITORIAN_VERIFY_STATE
if (!output || !scratch) throw Error('Run pnpm verify dreamwalk')
const profile = join(scratch, 'profile')
app.setPath('userData', profile)
process.env.GITORIAN_DEV_PROFILE = profile
seedWindowedProfile(profile)
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
const { sampleState } = await tsImport('../tests/workspace-fixture.ts', import.meta.url)
const week = '2026-10-12'
const state = sampleState(week)
state.settings.refreshMinutes = 0
state.activities[20].title =
    'Keep archived reports available in internationalizedRepositoryAdministrationWithoutBreakingLinks · ملخص التغييرات'
for (const repo of state.repositories) {
    repo.path = join(scratch, repo.name)
}
for (let i = 0; i < 3; i++) state.activities[i].date = `2026-10-12T1${i + 5}:00:00+03:00`
state.activities[3].date = '2026-10-16T16:48:00+03:00'
state.activities[6].date = '2026-10-17T18:28:00+03:00'
state.activities[7].date = '2026-10-18T23:41:00+03:00'
state.activities[3].description = 'Keep sending the remaining files after the device comes back online.'
state.activities[6].description = 'Show the last successful sync time when the server stops responding.'
state.activities[7].description =
    'A completed survey used to disappear when people quit the app offline. Write it to disk before starting the upload.'
state.activities[22].description = 'Keep a copy of each request until the server confirms it arrived.'
state.activities[21].description = 'Show the difference between a new survey and a missing connection.'
state.activities[22].changeRequest = { status: 'open', openedAt: state.activities[22].date, commitDates: [] }
for (const activity of state.activities) {
    if (activity.url)
        activity.url = activity.url.replace(
            'mobile-app',
            state.repositories.find((r) => r.id === activity.repositoryId).name
        )
}
await seedJournal(profile, state)
const { JournalDatabase } = await tsImport('../src/main/journal-database.ts', import.meta.url)
const { gitConfiguration } = await tsImport('../src/shared/activity-history.ts', import.meta.url)
const database = await JournalDatabase.open(join(profile, 'journal.sqlite'))
try {
    for (const repo of state.repositories)
        await database.saveCheckpoint(`git:${repo.id}`, {
            status: 'idle',
            historySince: week,
            historyTimezone: state.settings.timezone,
            configuration: gitConfiguration(repo, { settings: state.settings, restoreId: database.generation })
        })
} finally {
    await database.close()
}

app.once('browser-window-created', (_, win) => {
    const page = win.webContents
    page.setBackgroundThrottling(false)
    const errors = []
    page.on('console-message', (event) => {
        if (event.level === 'error') {
            errors.push(event.message)
            console.error(event.message)
        }
    })
    page.once('did-finish-load', async () => {
        const js = (code) => page.executeJavaScript(code)
        const record = (action, result) =>
            appendFileSync(join(output, 'actions.jsonl'), JSON.stringify({ action, result }) + '\n')
        const wait = (condition) =>
            js(`new Promise((resolve,reject)=>{
            const deadline=performance.now()+11000
            function check(){
                if(${condition}) return resolve(true)
                if(performance.now()>deadline) return reject(Error('Missing '+${JSON.stringify(condition)}+' '+document.body.innerText.slice(-600)))
                requestAnimationFrame(check)
            }
            check()
        })`)
        const frames = (n) =>
            js(`new Promise(resolve=>{let n=${n};const start=performance.now();function tick(t){
            if(--n<=0) resolve(Math.round(t-start));else requestAnimationFrame(tick)
        }requestAnimationFrame(tick)})`)
        const button = (text) =>
            `[...document.querySelectorAll('button')].find(b=>b.innerText.trim()===${JSON.stringify(text)})`
        const el = (selector) => `document.querySelector(${JSON.stringify(selector)})`
        const shot = async (name) => {
            await frames(3)
            writeFileSync(join(output, `${name}.png`), (await page.capturePage()).toPNG())
        }
        const key = (keyCode, modifiers = []) => {
            for (const type of ['keyDown', 'keyUp']) page.sendInputEvent({ type, keyCode, modifiers })
            record('Key', { keyCode, modifiers })
        }
        const click = async (expr, vertical = 0.5) => {
            await wait(expr)
            const point = await js(
                `(()=>{const r=(${expr}).getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height*${vertical})}})()`
            )
            for (const type of ['mouseDown', 'mouseUp'])
                page.sendInputEvent({ type, ...point, button: 'left', clickCount: 1 })
            record('Click', { expr, point })
        }
        const canvas = el('.dream-view')
        const prompt = el('.dream-prompt')
        const place = el('.dream-location')
        const title = el('.dream-record')
        const pageText = el('.dream-transcript')
        const progress = el('.dream-progress')
        const menu = el('.dream-pause')
        const chart = el('.dream-chart')
        const ready = () => wait(`${place} && document.activeElement===${canvas}`)
        const has = (selector, label) => wait(`${selector}?.textContent.includes(${JSON.stringify(label)})`)
        const count = (n) => wait(`${progress}?.textContent.trim()==='${n} / 23'`)
        const pickUp = async (label) => {
            key('E')
            await has(pageText, label)
            assert.equal(await js(`!!${el('.hub-detail-dialog')}`), false)
        }
        const putBack = async () => {
            key('E')
            await wait('!' + pageText)
            await ready()
        }
        const pause = async () => {
            key('Tab')
            await wait(`${menu}?.contains(document.activeElement)`)
        }
        const wake = async () => {
            await pause()
            await click(button('Wake up'))
            await wait('!' + canvas)
        }
        const captureMouse = async () => {
            win.focus()
            await wait('document.hasFocus()')
            await click(canvas)
            await wait('document.pointerLockElement===' + canvas)
            record('Mouse capture', await js(place + '.textContent'))
        }
        const media = (reduced) =>
            page.debugger.sendCommand('Emulation.setEmulatedMedia', {
                features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]
            })
        try {
            page.debugger.attach('1.3')
            await page.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true })
            await media(false)
            const url = new URL(page.getURL())
            url.searchParams.set('week', week)
            await win.loadURL(url.href)
            win.setMinimumSize(0, 0)
            win.setContentSize(1440, 900)
            await wait(el('.hub-activity'))
            await wait(button('Explore in 3D'))
            const before = await js(
                `window.journal.invoke({type:'state'}).then(r=>[r.state.activities.length,r.state.drafts.length])`
            )
            record('Disposable journal, activity and draft counts', before)
            record(
                'Week as read from the journal',
                await js(
                    `window.journal.invoke({type:'state'}).then(r=>r.state.activities.map(a=>[a.title,a.date,a.previousSource,a.contextOnly,a.kind]))`
                )
            )
            await shot('hub')
            await click(button('Explore in 3D'))
            await ready()

            await wait(prompt)
            await count(0)
            const first = 'Start the persistent upload queue'
            const second = 'Clarify empty survey states'
            await has(title, first)
            await frames(54)
            await shot('day-1')

            // A full phrase must be scheduled while holding the ticket, independently
            // of the notes produced when it first comes out of the machine.
            let notes = 0
            const changes = []
            page.on('audio-state-changed', (event) => changes.push(event.audible))
            page.debugger.on('message', (_, method, params) => {
                if (method === 'WebAudio.audioNodeCreated' && params.node.nodeType.includes('Oscillator')) notes++
            })
            await page.debugger.sendCommand('WebAudio.enable')
            key('M')
            await has(el('.dream-notice'), 'Sound on')
            const audioDeadline = Date.now() + 6000
            while (!page.isCurrentlyAudible() && Date.now() < audioDeadline) await frames(5)
            const audibleBefore = page.isCurrentlyAudible()
            changes.length = 0
            await pickUp(first)
            await frames(40)
            await shot('details')
            const startingNotes = notes
            await new Promise((resolve) => setTimeout(resolve, 7100))
            const audibleDuring = page.isCurrentlyAudible()
            const newNotes = notes - startingNotes
            await has(pageText, first)
            key('F')
            await has(pageText, 'sync/retry.ts')
            assert.equal(await js(`${pageText}.textContent.includes("From the patch")`), false)
            key('D')
            await has(pageText, second)
            await count(2)
            key('F')
            await has(pageText, '+ const BASE_DELAY_MS = 500')
            await has(pageText, '− const DELAY_MS = 1000')
            await frames(26)
            await shot('changes')
            key('Down')
            await has(el('.dream-reading'), '2 / ')
            key('F')
            await has(pageText, second)
            await putBack()
            const audibleAfter = page.isCurrentlyAudible()
            record('Soundtrack across a long activity read', {
                audibleBefore,
                audibleDuring,
                audibleAfter,
                changes,
                startingNotes,
                newNotes
            })
            assert.ok(
                audibleBefore && audibleDuring && audibleAfter && !changes.includes(false),
                'Audio cut out while reading'
            )
            assert.ok(newNotes > 0, 'Music stopped scheduling notes while details were open')
            key('M')
            await has(el('.dream-notice'), 'Sound off')
            await page.debugger.sendCommand('WebAudio.disable')
            await frames(34)
            await shot('star')
            key('C')
            await has(chart, second)
            key('Left')
            await has(chart, first)
            key('E')
            await wait('!' + chart)
            await has(title, first)
            await frames(30)
            await shot('revisit')
            key('C')
            await wait(chart)
            key('Escape')
            await wait('!' + chart)
            await ready()

            // Turn without dragging, pause and resume, then walk right through
            // the forward gate while there are still five unread Monday records.
            const turn = (x) => page.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: 0 })
            await captureMouse()
            await turn(0)
            await turn(384)
            await wait('!' + prompt)
            await shot('turn')
            key('Escape')
            await wait(menu)
            await click(button('Resume'))
            await ready()
            await wait('document.pointerLockElement===' + canvas)
            await turn(0)
            await frames(4)
            key('1')
            await has(title, first)
            await frames(9)
            await turn(82)
            await frames(6)
            for (const keyCode of ['Shift', 'W'])
                page.sendInputEvent({ type: 'keyDown', keyCode, modifiers: ['shift'] })
            await has(prompt, 'Enter the waiting room')
            await shot('threshold')
            await has(place, 'Tuesday, Oct 13')
            for (const keyCode of ['W', 'Shift']) page.sendInputEvent({ type: 'keyUp', keyCode })
            await pause()
            await wait('!document.pointerLockElement')
            await count(2)
            record(
                'Crossed the station threshold into the waiting room without clearing the day',
                await js(place + '.textContent')
            )
            key('Escape')
            await ready()

            const titles = new Set([first, second])
            for (let i = 2; i <= 7; i++) {
                key(String(i))
                await has(place, `Oct ${11 + i}`)
                await wait(prompt)
                await frames(34)
                await shot(`day-${i}`)
                const message = await js(title + '.textContent')
                assert.ok(message && !titles.has(message))
                await pickUp(message)
                titles.add(message)
                await count(titles.size)
                await frames(35)
                await shot(`read-${i}`)
                await putBack()
                if (i === 5 || i === 6) {
                    await frames(12)
                    await shot(`projection-${i}`)
                }
            }
            await has(el('.dream-notice'), 'last train')
            await pause()
            await shot('days')
            await click(button('Board the night train'))
            await ready()
            await has(place, 'The night train')
            await has(prompt, 'Take the return ticket')
            await frames(42)
            await shot('train')
            await pickUp('Seven days, 23 records')
            await has(pageText, first)
            assert.equal(await js(pageText + '.textContent.includes(' + JSON.stringify(second) + ')'), false)
            key('O')
            await frames(33)
            await shot('return-ticket')
            await putBack()
            await captureMouse()
            await turn(0)
            await turn(873)
            await has(prompt, 'Return to Monday')
            await shot('window')
            key('E')
            await has(place, 'Platform zero')
            await has(title, first)
            await pause()
            await click(button('Controls'))
            await has(el('.dream-guide'), 'Walk')
            await frames(17)
            await shot('controls')
            await click(button('Show places'))
            await wait(el('.dream-itinerary'))

            await js("Object.assign(document.documentElement.dataset,{theme:'light',accent:'blue'}); true")
            for (const width of [1024, 768, 390, 320]) {
                win.setContentSize(width, 800)
                await wait(`Math.abs(innerWidth-${width})<3`)
                await frames(20)
                const bounds = await js(
                    `[...document.querySelectorAll('.dreamwalk button')].map(b=>{const r=b.getBoundingClientRect();return [b.ariaLabel ?? b.innerText,r.left,r.right,innerWidth]})`
                )
                record('Button bounds', bounds)
                assert.ok(
                    bounds.length > 0 && bounds.every(([, left, right, viewport]) => left >= 0 && right <= viewport),
                    JSON.stringify(bounds)
                )
                await shot(width === 390 ? 'narrow' : String(width))
            }
            key('Escape')
            await ready()
            key('N')
            await has(title, 'Keep archived reports')
            await count(titles.size)
            key('E')
            await has(pageText, 'ملخص التغييرات')
            const long = await js(title + '.textContent')
            titles.add(long)
            await count(titles.size)
            await frames(48)
            await shot('long-title')
            key('Down')
            await has(el('.dream-reading'), '2 / ')
            await frames(12)
            await shot('long-second')
            await putBack()
            await js("Object.assign(document.documentElement.dataset,{theme:'dark',accent:'neutral'}); true")
            win.setContentSize(1280, 810)
            await wait('Math.abs(innerWidth-1280)<3')
            await media(true)
            key('3')
            await has(place, 'The drowned district')
            await frames(24)
            const water = async () => (await page.capturePage({ x: 430, y: 330, width: 420, height: 240 })).toBitmap()
            const still = await water()
            await frames(35)
            assert.ok(still.equals(await water()), 'Reduced motion should keep the view still between inputs')
            page.sendInputEvent({ type: 'keyDown', keyCode: 'Right' })
            await wait('!' + prompt)
            page.sendInputEvent({ type: 'keyUp', keyCode: 'Right' })
            await frames(4)
            assert.ok(!still.equals(await water()), 'Keyboard turning should still work')
            record('Reduced motion', 'Still while idle, turns with the keyboard')
            for (let i = titles.size + 1; i <= 23; i++) {
                const previous = await js(title + '.textContent')
                key('N')
                await wait(`${title}?.textContent && ${title}.textContent!==${JSON.stringify(previous)}`)
                const message = await js(title + '.textContent')
                assert.ok(!titles.has(message), `Already read ${message}`)
                titles.add(message)
                await pickUp(message)
                await putBack()
                await count(i)
            }
            record('Reached all activities across seven days', [...titles])
            key('N')
            await wait(chart)
            await frames(12)
            await shot('constellation')
            key('Escape')
            await wait('!' + chart)
            const last = await js(place + '.textContent')
            await js(`${canvas}.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`)
            await wait(button('Try again'))
            await frames(24)
            await shot('recovery')
            await click(button('Try again'))
            await ready()
            await count(23)
            await has(place, last)
            await shot('restored')
            await pause()
            await wait(button('Board the night train'))
            await click(button('Wake up'))
            await wait(`!${canvas} && document.activeElement===${button('Explore in 3D')}`)

            const after = await js(
                `window.journal.invoke({type:'state'}).then(r=>[r.state.activities.length,r.state.drafts.length])`
            )
            assert.deepEqual(after, before)
            record('Returned to hub with focus and unchanged journal counts', after)
            const filter = el('.activity-day-filter button[role="combobox"]')
            await click(filter)
            const wednesday = `[...document.querySelectorAll('[role="option"]')].find(o=>o.innerText.includes('Wednesday'))`
            await wait(wednesday)
            await frames(20)
            await click(wednesday)
            await wait(`${filter}?.innerText.includes('Wed') && ${filter}.getAttribute('aria-expanded')==='false'`)
            const commits = "document.querySelectorAll('.hub-filter-chip')[1]"
            await click(commits)
            await wait(`${commits}?.getAttribute('aria-pressed')==='true' && document.activeElement===${commits}`)
            const filtered = await js(`[...document.querySelectorAll('.hub-activity')].map(row=>row.textContent)`)
            key('K', [process.platform === 'darwin' ? 'meta' : 'control'])
            const search = el('[data-command-palette] input')
            await wait(`${search} && document.activeElement===${search}`)
            await page.insertText('Explore in 3D')
            await wait(`${search}.value==='Explore in 3D'`)
            await frames(10)
            key('Enter')
            await ready()
            await has(place, 'Wednesday, Oct 14')
            await count(0)
            key('Right', ['alt'])
            await frames(13)
            await has(place, 'Wednesday, Oct 14')
            await shot('from-palette')
            await wake()
            await wait(`!${canvas} && document.activeElement===${commits}`)
            assert.deepEqual(
                await js(`[...document.querySelectorAll('.hub-activity')].map(row=>row.textContent)`),
                filtered
            )
            record('Palette honored Wednesday and waking preserved the filtered timeline', filtered.length)
            key('Right', ['alt'])
            await wait(
                `${el('.hub-period')}?.innerText.includes('Oct 19') && !${button('Explore in 3D')}?.hasAttribute('aria-busy')`
            )
            await click(button('Explore in 3D'))
            await ready()
            await has(progress, '0 / 0')
            for (let i = 1; i <= 7; i++) {
                key(String(i))
                await has(place, `Oct ${18 + i}`)
                await pickUp('No activity')
                if (i === 1) await shot('quiet-week')
                await putBack()
            }
            await pause()
            await click(button('Board the night train'))
            await has(place, 'The night train')
            await pickUp('Seven quiet days')
            await has(progress, '0 / 0')
            await shot('quiet-train')
            await putBack()
            await wake()
            await wait(`document.activeElement===${button('Explore in 3D')}`)
            key('Left', ['alt'])
            await wait(`${el('.hub-period')}?.innerText.includes('Oct 12') && ${el('.hub-activity')}`)
            await click(button('Explore in 3D'))
            await ready()
            key('1')
            await has(title, first)
            await pickUp(first)
            await pause()
            await click(button('Open in workspace'))
            await wait(`!${canvas} && ${el('.ws-inspector-title')}?.innerText.includes(${JSON.stringify(first)})`)
            await wait(el('.ws-details-content'))
            await shot('workspace')
            page.debugger.detach()
            assert.deepEqual(errors, [])
            writeFileSync(join(output, 'journey.json'), JSON.stringify({ passed: true, week, before, first, after }))
            win.close()
        } catch (error) {
            console.error(error)
            await shot('failure')
            writeFileSync(join(output, 'journey.json'), JSON.stringify({ passed: false, error: String(error) }))
            win.close()
        }
    })
})
await import(pathToFileURL(resolve('out/main/index.js')).href)
