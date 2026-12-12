import { finishSmoke } from './smoke-exit.mjs'
import { seedWindowedProfile } from './seed-windowed-profile.mjs'
import { app, dialog, shell } from 'electron'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const scratch = process.env.GITORIAN_VERIFY_STATE
const output = process.env.GITORIAN_VERIFY_OUTPUT
if (!scratch || !output) throw new Error('Run pnpm verify hub-dialog')
app.setPath('userData', join(scratch, 'profile'))
seedWindowedProfile(app.getPath('userData'))
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
const samples = [
    { name: 'weekly-j', count: 18, title: 'Polish the weekly overview' },
    { name: 'design-system', count: 11, title: 'Refine chart interactions' },
    { name: 'api-service', count: 7, title: 'Improve request validation' },
    { name: 'docs-site', count: 4, title: 'Document the new workflow' }
]
const longBranch = 't3/codebase-quality-guardrails'
const singleBranch = 'review-' + 'longbranchname'.repeat(7)
const manyBranches = Array.from({ length: 24 }, (_, index) => `review/${index + 1}-activity-projection`)
const repositories = samples.map((sample, index) => {
    const repository = join(scratch, sample.name)
    mkdirSync(repository)
    const git = (...args) => execFileSync('git', args, { cwd: repository, windowsHide: true, stdio: 'ignore' })
    git('init', '-b', 'main')
    git('config', 'user.name', 'Fixture author')
    git('config', 'user.email', 'fixture@example.com')
    if (index === 0) git('remote', 'add', 'origin', 'https://github.com/gitorian-example/weekly-j.git')
    if (index === 2) git('remote', 'add', 'origin', 'https://gitlab.com/gitorian-example/api-service.git')
    for (let i = 0; i < sample.count; i++) git('commit', '--allow-empty', '-m', `${sample.title} (${i + 1})`)
    if (index === 0) {
        git('branch', '-m', longBranch)
        git('update-ref', `refs/remotes/origin/${longBranch}`, 'HEAD')
    }
    if (index === 1) for (const branch of manyBranches) git('branch', branch)
    if (index === 2) git('branch', '-m', singleBranch)
    return repository
})
let importIndex = 0
dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [repositories[importIndex++]] })
const pause = (ms) => new Promise((done) => setTimeout(done, ms))
let started = false
app.on('browser-window-created', (_, window) => {
    window.show = () => window.showInactive()
    window.webContents.setBackgroundThrottling(false)
    window.webContents.once('did-finish-load', async () => {
        if (started) return
        started = true
        const js = (source) => window.webContents.executeJavaScript(source)
        const record = (value) => appendFileSync(join(output, 'actions.jsonl'), JSON.stringify(value) + '\n')
        const wait = async (source, ready = Boolean) => {
            for (let i = 0; i < 120; i++) {
                const value = await js(source)
                if (ready(value)) return value
                await pause(50)
            }
            throw new Error(`Timed out: ${source}`)
        }
        try {
            await wait(`!!document.querySelector('[aria-label="Open settings"]')`)
            // Retire onboarding only in this disposable profile. Repository import is fixture setup.
            await js(
                `Object.keys(localStorage).filter(key => key.startsWith('gitorian:onboarding:v1:')).forEach(key => localStorage.setItem(key, 'dismissed')); localStorage.setItem('gitorian:onboarding:v1:local', 'dismissed')`
            )
            await new Promise((done) => {
                window.webContents.once('did-finish-load', done)
                window.webContents.reload()
            })
            await wait('!!document.querySelector(".hub-filters")')
            for (const sample of samples)
                record({ sample, setup: await js(`window.journal.invoke({type:'addRepository'})`) })
            await new Promise((done) => {
                window.webContents.once('did-finish-load', done)
                window.webContents.reload()
            })
            await wait(`!!document.querySelector('[aria-label="Refresh activity"]')`)
            await js(`document.querySelector('[aria-label="Refresh activity"]').click()`)
            await wait(`document.querySelectorAll('.hub-activity').length >= 5`)
            await wait(`document.querySelectorAll('.repository-chart button').length === 4`)
            const fixture = await js(`window.journal.invoke({type:'state'})`)
            assert.equal(fixture.state.activities.length, 40, 'Sample activity count')
            assert.equal(fixture.state.repositories.length, 4, 'Sample repository count')
            record({ fixture: samples, totalActivities: fixture.state.activities.length })
            await pause(500)
            window.setSize(1440, 1000)
            await js(`document.querySelector('.repository-activity').scrollIntoView({block:'center'})`)
            await pause(900)
            writeFileSync(join(output, 'repository-waffle.png'), (await window.webContents.capturePage()).toPNG())
            // Expand the real timeline to give the sidebar room to remain docked.
            await js(
                `Array.from(document.querySelectorAll('button')).find(button => button.textContent.includes('Show 35 more')).click()`
            )
            await wait(`document.querySelectorAll('.hub-activity').length === 40`)
            await pause(700)
            const dock = await js(`(() => {
                const card = document.querySelector('.repository-activity')
                const viewport = document.querySelector('.hub-scroll').firstElementChild
                const top = card.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop
                viewport.scrollTop = top + 180
                return { top, inset: parseFloat(getComputedStyle(card).top) }
            })()`)
            await pause(500)
            const firstDock = await js(`document.querySelector('.repository-activity').getBoundingClientRect().top`)
            await js(`document.querySelector('.hub-scroll').firstElementChild.scrollTop += 160`)
            await pause(500)
            const secondDock = await js(`document.querySelector('.repository-activity').getBoundingClientRect().top`)
            assert.ok(Math.abs(firstDock - secondDock) < 2, 'Repository card stays docked while activity scrolls')
            record({ action: 'Scroll expanded activity with sticky repository card', dock, firstDock, secondDock })
            writeFileSync(join(output, 'repository-sticky.png'), (await window.webContents.capturePage()).toPNG())
            await js(`document.querySelector('.hub-scroll').firstElementChild.scrollTop = 0`)
            const measure = () =>
                js(`(() => {
                const rect = node => { const r = node.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height} }
                return {root:rect(document.querySelector('#root')), hub:rect(document.querySelector('.hub-scroll')),
                    body:rect(document.body), margin:getComputedStyle(document.body).margin,
                    padding:getComputedStyle(document.body).padding, scrollWidth:document.documentElement.scrollWidth,
                    width:innerWidth, height:innerHeight, scrollHeight:document.documentElement.scrollHeight,
                    overlays:Array.from(document.querySelectorAll('[data-backdrop]')).map(rect)}
            })()`)
            for (const presentation of ['windowed', 'maximized', 'restored']) {
                if (presentation === 'maximized') window.maximize()
                if (presentation === 'restored') {
                    window.unmaximize()
                    window.setSize(1000, 720)
                }
                await js(`document.querySelector('.hub-activity').scrollIntoView({block:'center'})`)
                await pause(400)
                const before = await measure()
                const beforeImage = await window.webContents.capturePage()
                writeFileSync(join(output, `hub-before-${presentation}.png`), beforeImage.toPNG())
                await js(`document.querySelector('.hub-activity').click()`)
                await wait(`!!document.querySelector('.hub-detail-dialog')`)
                await pause(650)
                const after = await measure()
                record({ action: 'Open activity details', presentation, before, after })
                const afterImage = await window.webContents.capturePage()
                writeFileSync(join(output, `hub-dialog-${presentation}.png`), afterImage.toPNG())
                const edgePixels = (image) => {
                    const { width, height } = image.getSize()
                    const pixels = image.toBitmap()
                    return [3, width - 4].map((x) =>
                        Array.from(
                            pixels.subarray(
                                (Math.floor(height / 2) * width + x) * 4,
                                (Math.floor(height / 2) * width + x) * 4 + 4
                            )
                        )
                    )
                }
                record({ beforeEdges: edgePixels(beforeImage), afterEdges: edgePixels(afterImage) })
                assert.deepEqual(
                    edgePixels(afterImage),
                    edgePixels(beforeImage),
                    'Dialog backdrop darkened the native side frame'
                )
                assert.deepEqual(after.root, before.root, 'Opening a dialog shifted the app frame')
                assert.equal(after.scrollWidth, before.scrollWidth, 'Dialog changed horizontal overflow')
                assert.equal(after.scrollHeight, before.scrollHeight, 'Dialog changed vertical overflow')
                await js(`document.querySelector('.hub-detail-dialog [aria-label="Close dialog"]').click()`)
                await pause(500)
                assert.deepEqual((await measure()).root, before.root, 'Closing changed the app frame')
            }
            const branchTrigger = '.hub-detail-branch-trigger'
            const branchPopover = '.hub-detail-branch-popover[data-state="open"]'
            /** @param {string} name */
            const captureDialog = async (name) => {
                const rect = await js(`(() => {
                    const {x,y,width,height}=document.querySelector('.hub-detail-dialog').getBoundingClientRect()
                    return {x:Math.floor(x),y:Math.floor(y),width:Math.ceil(width),height:Math.ceil(height)}
                })()`)
                writeFileSync(join(output, name + '.png'), (await window.webContents.capturePage(rect)).toPNG())
            }
            const assertBranchLayout = async () => {
                const layout = await wait(
                    `(() => {
                    const text = document.querySelector('.hub-detail-primary-branch')
                    const trigger = text.closest('button')
                    const panel = document.querySelector(${JSON.stringify(branchPopover)})
                    const row = trigger.closest('dd').getBoundingClientRect()
                    const button = trigger.getBoundingClientRect()
                    const code = text.getBoundingClientRect()
                    const popover = panel?.getBoundingClientRect()
                    return {
                        width: innerWidth,
                        inline: code.height < 2 * parseFloat(getComputedStyle(text).lineHeight) && button.right <= row.right + 1,
                        fits: !popover || (popover.left >= 0 && popover.right <= innerWidth + 1 && popover.top >= 0 && popover.bottom <= innerHeight + 1)
                    }
                })()`,
                    (value) => value.inline && value.fits
                )
                record({ action: 'Measure branch disclosure', ...layout })
            }
            const cdp = window.webContents.debugger
            cdp.attach('1.3')
            const sourceLink = "document.querySelector('a.hub-detail-source-link')"
            /**
             * @param {'GitHub' | 'GitLab'} provider
             * @param {'light' | 'dark'} theme
             * @param {boolean} stacked
             */
            const hoverSourceLink = async (provider, theme, stacked) => {
                await js(`document.documentElement.dataset.theme = ${JSON.stringify(theme)}`)
                const layout = await js(`(() => {
                    const link = ${sourceLink}
                    const button = link.closest('footer').querySelector('button')
                    const box = link.getBoundingClientRect()
                    const action = button.getBoundingClientRect()
                    const text = document.createRange()
                    text.selectNodeContents(link.firstChild)
                    const gutter = document.querySelector('.hub-detail-meta').getBoundingClientRect().left
                    const probe = document.createElement('span')
                    probe.style.cssText = 'position:absolute;color:var(--foreground);background:var(--surface-muted)'
                    link.append(probe)
                    const {color, backgroundColor} = getComputedStyle(probe)
                    probe.remove()
                    return {
                        point: {x:box.x + box.width / 2, y:box.y + box.height / 2},
                        label: link.innerText.trim(), radius: getComputedStyle(button).borderRadius, color, backgroundColor,
                        aligned: Math.abs(text.getBoundingClientRect().left - gutter) <= 1 && box.top === action.top,
                        stacked: box.bottom <= action.top && box.left === action.left && box.right === action.right &&
                            Math.abs(box.left - gutter) <= 1 && box.right <= innerWidth
                    }
                })()`)
                assert.equal(layout.label, 'View on ' + provider)
                assert.ok(stacked ? layout.stacked : layout.aligned, JSON.stringify(layout))
                await cdp.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', ...layout.point })
                await wait(
                    `${sourceLink}.matches(':hover') && getComputedStyle(${sourceLink}).backgroundColor === ${JSON.stringify(layout.backgroundColor)}`
                )
                const style = await js(`(() => {
                    const {color, backgroundColor, borderRadius, textDecorationLine, transitionProperty} = getComputedStyle(${sourceLink})
                    return {color, backgroundColor, borderRadius, textDecorationLine, transitionProperty}
                })()`)
                assert.equal(style.textDecorationLine, 'none')
                assert.equal(style.color, layout.color)
                assert.equal(style.borderRadius, layout.radius)
                record({ action: 'Hover source link', provider, theme, stacked, layout, style })
                await captureDialog('source-hover-' + (stacked ? 'narrow' : theme))
                return { point: layout.point, ...style }
            }
            window.setContentSize(1280, 880)
            for (const [index, refs] of [
                [0, [longBranch, `origin/${longBranch}`]],
                [1, ['main', ...manyBranches]],
                [2, [singleBranch]]
            ]) {
                const reduced = index === 2
                await cdp.sendCommand('Emulation.setEmulatedMedia', {
                    features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }]
                })
                const sample = samples[index]
                const title = `${sample.title} (${sample.count})`
                await js(
                    `[...document.querySelectorAll('.hub-activity')].find(row => row.textContent.includes(${JSON.stringify(title)})).click()`
                )
                await wait(`!!document.querySelector('${branchTrigger}')`)
                await pause(400)
                await assertBranchLayout()
                if (index === 0) await captureDialog('branches-closed')
                await js(`document.querySelector('${branchTrigger}').click()`)
                await wait(`!!document.querySelector(${JSON.stringify(branchPopover)})`)
                await pause(320)
                const list = await js(
                    `[...document.querySelectorAll('.hub-detail-branch-list code')].map(name => name.textContent)`
                )
                assert.deepEqual([...list].sort(), [...refs].sort(), 'Popover displays every exact ref')
                const summary = await js(`document.querySelector('.hub-detail-primary-branch').textContent`)
                assert.equal(list[0], summary, 'The summary ref comes first in the popover')
                await assertBranchLayout()
                if (index === 0) await captureDialog('branches-open')
                if (index === 1) {
                    const center = await js(`(() => {
                        const {x,y,width,height} = document.querySelector('.hub-detail-branch-viewport').getBoundingClientRect()
                        return {x:x+width/2,y:y+height/2}
                    })()`)
                    await cdp.sendCommand('Input.dispatchMouseEvent', {
                        type: 'mouseWheel',
                        ...center,
                        deltaX: 0,
                        deltaY: 240
                    })
                    await wait(`document.querySelector('.hub-detail-branch-viewport').scrollTop > 0`)
                }
                if (index === 2) {
                    window.setMinimumSize(300, 400)
                    for (const width of [1440, 1024, 768, 390, 320]) {
                        window.setContentSize(width, 810)
                        await wait(`Math.abs(innerWidth - ${width}) <= 2`)
                        await assertBranchLayout()
                    }
                    window.setContentSize(1024, 810)
                    window.webContents.setZoomFactor(2)
                    await wait('Math.abs(innerWidth - 512) <= 2')
                    await assertBranchLayout()
                    window.webContents.setZoomFactor(1)
                }
                await js(
                    `document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}))`
                )
                await wait(
                    `document.activeElement?.matches('${branchTrigger}') && !document.querySelector(${JSON.stringify(branchPopover)})`
                )
                if (index === 0 || index === 2) {
                    await js("document.querySelector('.hub-detail-dialog').focus()")
                    if (index === 0) await hoverSourceLink('GitHub', 'light', false)
                    else {
                        // Just above the stacking breakpoint both labels and their icons still need to fit.
                        window.setContentSize(390, 810)
                        await wait('Math.abs(innerWidth - 390) <= 2')
                        await wait(`(() => {
                            const link = ${sourceLink}
                            const button = link.closest('footer').querySelector('button')
                            return [link, button].every(control => {
                                const icon = control.querySelector('svg').getBoundingClientRect()
                                return Math.abs(icon.width - 16) < 0.1 && icon.right <= control.getBoundingClientRect().right
                            }) && link.getBoundingClientRect().right <= button.getBoundingClientRect().left
                        })()`)
                        window.setContentSize(320, 810)
                        await wait('Math.abs(innerWidth - 320) <= 2')
                    }
                    const { point, color, transitionProperty } =
                        index === 0
                            ? await hoverSourceLink('GitHub', 'dark', false)
                            : await hoverSourceLink('GitLab', 'dark', true)
                    await cdp.sendCommand('Input.dispatchMouseEvent', {
                        type: 'mousePressed',
                        button: 'left',
                        clickCount: 1,
                        ...point
                    })
                    await wait(`${sourceLink}.matches(':active')`)
                    const transform = `getComputedStyle(${sourceLink}).transform`
                    if (reduced) {
                        assert.equal(transitionProperty, 'none')
                        await pause(200)
                        assert.equal(await js(transform), 'none')
                    } else {
                        await wait(`new DOMMatrix(${transform}).a < 0.99`)
                        await cdp.sendCommand('Emulation.setEmulatedMedia', {
                            features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
                        })
                        await wait(`${transform} === 'none'`)
                    }
                    // Cancel this press, then activate the same link from the keyboard.
                    await cdp.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0, buttons: 1 })
                    await cdp.sendCommand('Input.dispatchMouseEvent', {
                        type: 'mouseReleased',
                        x: 0,
                        y: 0,
                        button: 'left',
                        clickCount: 1
                    })
                    await js("document.querySelector('.hub-detail-footer button').focus()")
                    for (const type of ['keyDown', 'keyUp'])
                        window.webContents.sendInputEvent({ type, keyCode: 'Tab', modifiers: ['shift'] })
                    await wait(
                        `${sourceLink}.matches(':focus-visible') && getComputedStyle(${sourceLink}).borderTopColor === ${JSON.stringify(color)}`
                    )
                    const opened = new Promise((resolve) => {
                        shell.openExternal = (url) => {
                            resolve(url)
                            return Promise.resolve()
                        }
                    })
                    for (const type of ['keyDown', 'keyUp'])
                        window.webContents.sendInputEvent({ type, keyCode: 'Enter' })
                    const url = await Promise.race([opened, pause(3000)])
                    assert.equal(url, fixture.state.activities.find((activity) => activity.title === title).url)
                    record({ action: 'Press source link, focus with Shift+Tab and open with Enter', reduced, url })
                }
                await js(`document.querySelector('.hub-detail-dialog [aria-label="Close dialog"]').click()`)
                await wait(`!document.querySelector('.hub-detail-dialog')`)
            }
            cdp.detach()
            writeFileSync(join(output, 'journey.json'), JSON.stringify({ passed: true }))
            window.close()
        } catch (error) {
            console.error(error)
            writeFileSync(join(output, 'failure.png'), (await window.webContents.capturePage()).toPNG())
            finishSmoke(false)
        }
    })
})
await import(pathToFileURL(resolve('out/main/index.js')).href)
