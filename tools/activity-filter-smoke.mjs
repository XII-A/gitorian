import { finishSmoke } from './smoke-exit.mjs'
import { seedWindowedProfile } from './seed-windowed-profile.mjs'
import { tsImport } from 'tsx/esm/api'
import { seedJournal } from './seed-journal.mjs'
import { app } from 'electron'
import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
    checkActivityFilterReset,
    checkTypeHighlight,
    measureHubDock,
    measureProjectPickerSelection
} from './activity-filter-check.mjs'

/** Sample the visible face and its live anchor in the same renderer frame, including the inline handoff. */
async function scrollPastDock(pickDay, measureDock) {
    const dock = document.querySelector('.hub-filter-dock')
    const anchor = dock.querySelector(`${pickDay ? '.activity-day-filter' : '.project-filter'} [data-part="anchor"]`)
    const view = document.querySelector('.hub-scroll').firstElementChild
    const popup = document.querySelector('[data-floating][data-open]')
    const shape = popup.firstElementChild
    const edge = popup.dataset.align === 'end' ? 'right' : 'left'
    const origin = view.scrollTop
    const frames = []
    const start = performance.now()
    const sample = () => {
        const target = anchor.getBoundingClientRect()
        const face = (popup.isConnected ? shape : anchor.querySelector('[role="combobox"]')).getBoundingClientRect()
        const glass = measureDock()
        const material = shape
            .getAnimations({ subtree: true })
            .filter((animation) => animation instanceof CSSTransition && animation.effect.target === shape)
        frames.push({
            ms: performance.now() - start,
            scroll: view.scrollTop - origin,
            open: popup.hasAttribute('data-open') && popup.isConnected,
            floating: popup.isConnected,
            yError: face.top - target.top,
            edgeError: face[edge] - target[edge],
            anchorY: target.top,
            glassX: glass.x,
            glassWidth: glass.width,
            pinned: dock.hasAttribute('data-stuck'),
            materialDelay: Math.max(0, ...material.map((animation) => animation.effect.getTiming().delay)),
            delay: getComputedStyle(shape).transitionDelay,
            triggerFocused: document.activeElement?.matches('button[role="combobox"]')
        })
    }
    sample()
    if (pickDay) {
        const options = [...popup.querySelectorAll('[role="option"]')]
        options.find((option) => option.textContent.includes('Wednesday')).click()
    } else {
        for (const distance of [12, 20]) {
            view.scrollTop = origin + distance
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            sample()
            if (
                !frames.at(-1).open ||
                Math.abs(frames.at(-1).scroll - distance) > 0.01 ||
                document.activeElement !== popup.querySelector('input') ||
                Math.abs(frames.at(-1).glassWidth - frames[0].glassWidth) > 1 ||
                (distance === 20 && !frames.at(-1).pinned)
            )
                throw new Error('Small page scroll: ' + JSON.stringify(frames.at(-1)))
        }
    }
    view.scrollBy({ top: 240, behavior: 'smooth' })
    do {
        await new Promise(requestAnimationFrame)
        sample()
    } while (performance.now() - start < 1250)
    return { frames, settled: measureDock(), pinned: dock.hasAttribute('data-stuck') }
}

const output = process.env.GITORIAN_VERIFY_OUTPUT
if (!process.env.GITORIAN_VERIFY_STATE || !output) throw new Error('Run pnpm verify activity-filters')
const directory = join(process.env.GITORIAN_VERIFY_STATE, 'profile')
app.setPath('userData', directory)
seedWindowedProfile(app.getPath('userData'))
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
let started = false
app.on('browser-window-created', (_, window) => {
    window.show = () => window.showInactive()
    window.webContents.setBackgroundThrottling(false)
    window.webContents.once('did-finish-load', async () => {
        if (started) return
        started = true
        const js = async (source) => {
            try {
                return await window.webContents.executeJavaScript(source)
            } catch (cause) {
                throw new Error(`Renderer check failed at ${source.slice(0, 220)}`, { cause })
            }
        }
        const wait = async (source) => {
            for (let i = 0; i < 100; i++) {
                if (await js(source)) return
                await new Promise((done) => setTimeout(done, 25))
            }
            throw new Error(`Activity filter check timed out: ${source}`)
        }
        const key = (keyCode) => {
            window.webContents.sendInputEvent({ type: 'keyDown', keyCode })
            if (keyCode === 'Return') window.webContents.sendInputEvent({ type: 'char', keyCode: '\r' })
            window.webContents.sendInputEvent({ type: 'keyUp', keyCode })
        }
        const checkProjectPickerPosition = async (screen) => {
            const geometry = await js(`(${measureProjectPickerSelection.toString()})()`)
            writeFileSync(join(output, `${screen}-project-selection-position.json`), JSON.stringify(geometry, null, 2))
            if (geometry.maxDrift !== 0) throw new Error(`Project selection moved the ${screen} picker`)
        }
        try {
            const base = window.webContents.getURL().split('?')[0]
            await window.loadURL(base + '?workspace=true&week=2026-10-05')
            for (let attempt = 0; attempt < 100; attempt++) {
                if (await window.webContents.executeJavaScript(`!!document.querySelector('.ws-activity-filters')`))
                    break
                await new Promise((resolve) => setTimeout(resolve, 25))
            }
            // Keep the real pointer off the toolbar to prove that its resting cue is visible.
            window.webContents.sendInputEvent({ type: 'mouseMove', x: 1, y: 1 })
            const result = await window.webContents.executeJavaScript(`(${checkActivityFilterReset.toString()})()`)
            await checkProjectPickerPosition('workspace')
            window.focus()
            window.webContents.focus()
            await js(
                `document.querySelector('.ws-activity-filters').style.width='320px';document.querySelector('.activity-day-filter [role="combobox"]').focus()`
            )
            key('Down')
            await wait(`document.activeElement?.getAttribute('aria-expanded')==='true'`)
            const originalSize = window.getContentSize()
            const [, minimumHeight] = window.getMinimumSize()
            window.setContentSize(originalSize[0], minimumHeight)
            await new Promise((done) => setTimeout(done, 500))
            const menuFitsAfterResize = await js(
                `(()=>{const list=document.getElementById(document.activeElement.getAttribute('aria-controls'));const option=list.querySelectorAll('[role="option"]')[7];const r=option.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top>=0&&r.bottom<=innerHeight&&(hit===option||option.contains(hit))})()`
            )
            key('Escape')
            await wait(`document.activeElement===document.querySelector('.activity-day-filter [role="combobox"]')`)
            window.setContentSize(...originalSize)
            const visibleFocus = await js(`getComputedStyle(document.activeElement).outlineStyle!=='none'`)
            key('Down')
            await wait(`document.activeElement?.getAttribute('aria-expanded')==='true'`)
            key('Tab')
            await wait(`document.activeElement===document.querySelector('.project-filter [role="combobox"]')`)
            key('Down')
            await wait(
                `document.activeElement?.tagName==='INPUT' && document.activeElement.getAttribute('role')==='combobox'`
            )
            window.webContents.insertText('developer')
            await wait(`document.activeElement.value==='developer'`)
            key('Return')
            await wait(
                `document.activeElement?.tagName==='INPUT' && document.querySelector('[role="listbox"][aria-multiselectable="true"] [role="option"][aria-selected="true"]')?.textContent==='developer-docs'`
            )
            window.webContents.insertText('mobile')
            await wait(`document.activeElement.value==='mobile'`)
            key('Return')
            await wait(
                `document.querySelector('.project-chip[data-open] button[role="combobox"]')?.title==='developer-docs and 1 more project'`
            )
            key('Escape')
            await wait(`document.querySelector('.project-filter [role="combobox"]')?.textContent.includes('+1')`)
            key('Down')
            await wait(`document.activeElement?.tagName==='INPUT'`)
            window.webContents.insertText('mobile')
            await wait(`document.activeElement.value==='mobile'`)
            key('Return')
            key('Escape')
            await wait(`document.querySelector('.project-filter [role="combobox"]')?.title==='developer-docs'`)
            const selectionRestoresFocus = await js(
                `document.activeElement===document.querySelector('.project-filter [role="combobox"]')`
            )
            key('Down')
            await wait(`document.activeElement?.tagName==='INPUT'`)
            key('Home')
            key('Return')
            key('Escape')
            await wait(`document.querySelector('.project-filter [role="combobox"]')?.title==='All projects'`)
            result.keyboard = {
                visibleFocus,
                tabToProjects: true,
                selectionRestoresFocus,
                searchAndReset: true,
                menuFitsAfterResize
            }
            // A close can still be moving when the next keyboard action arrives. Keep
            // the new menu usable, and never restore old focus after Tab has moved on.
            key('Down')
            await wait(`document.activeElement?.tagName==='INPUT'`)
            key('Escape')
            await wait(
                `document.activeElement?.tagName==='BUTTON' && document.activeElement.getAttribute('aria-expanded')==='false'`
            )
            key('Down')
            await wait(
                `document.activeElement?.tagName==='INPUT' && document.activeElement.getAttribute('aria-expanded')==='true'`
            )
            await new Promise((done) => setTimeout(done, 1000))
            const reopenedMenuUsable = await js(
                `document.activeElement?.tagName==='INPUT' && document.activeElement.getAttribute('aria-expanded')==='true'`
            )
            if (!reopenedMenuUsable) throw new Error('A previous close interrupted the reopened project menu')
            key('Escape')
            await wait(
                `document.activeElement?.tagName==='BUTTON' && document.activeElement.getAttribute('aria-expanded')==='false'`
            )
            key('Tab')
            await wait(`document.activeElement===document.querySelector('.ws-activity-viewport')`)
            await new Promise((done) => setTimeout(done, 1000))
            const tabFocusRetained = await js(
                `document.activeElement===document.querySelector('.ws-activity-viewport')`
            )
            if (!tabFocusRetained) throw new Error('Closing the project menu stole focus back after Tab')
            result.keyboard.reopenedMenuUsable = reopenedMenuUsable
            result.keyboard.tabFocusRetained = tabFocusRetained
            result.passed &&= visibleFocus && selectionRestoresFocus && menuFitsAfterResize
            const hoverPoint = await js(
                `(()=>{const r=document.querySelector('.activity-filter-viewport').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()`
            )
            window.webContents.sendInputEvent({ type: 'mouseMove', ...hoverPoint })
            await wait(
                `Number(getComputedStyle(document.querySelector('.activity-filter-scroll [data-axis="x"]')).opacity)>.9`
            )
            result.scrollbarRevealedOnHover = true
            window.webContents.sendInputEvent({ type: 'mouseMove', x: 1, y: 1 })
            await wait(
                `Number(getComputedStyle(document.querySelector('.activity-filter-scroll [data-axis="x"]')).opacity)<.01`
            )
            result.scrollbarHidesAfterHover = true
            writeFileSync(join(output, 'actions.jsonl'), JSON.stringify(result) + '\n')
            if (!result.passed) throw new Error('Workspace filter checks failed. See actions.jsonl')
            await window.webContents.executeJavaScript(
                `document.querySelector('.ws-frame').style.gridTemplateColumns='480px minmax(0, 1fr) 320px';document.querySelector('.ws-activity-filters').style.width='';document.querySelector('.activity-filter-viewport').scrollLeft=0`
            )
            await new Promise((done) => setTimeout(done, 500))
            writeFileSync(join(output, 'grouped-filters.png'), (await window.webContents.capturePage()).toPNG())
            await window.loadURL(base + '?workspace=true&week=2026-10-12')
            await wait(`document.querySelector('.ws-activity-label')?.textContent.includes('1,024 events') &&
                document.querySelector('.ws-filter-chip .activity-filter-count')?.textContent === '1,024'`)
            window.setContentSize(1160, 700)
            window.webContents.setZoomFactor(2)
            await wait(
                `innerWidth === 580 && getComputedStyle(document.querySelector('.ws-frame')).overflowY === 'auto'`
            )
            await js(`document.querySelector('.ws-filter-chip').focus()`)
            await wait(`(() => {
                const chip = document.activeElement, r = chip.getBoundingClientRect()
                return chip.matches('.ws-filter-chip') && chip.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))
                    && document.querySelector('.ws-frame').scrollTop > 0
            })()`)
            window.webContents.setZoomFactor(1)
            window.setContentSize(...originalSize)
            // Appearance evidence only: keep timing and surface polish a manual review.
            await window.loadURL(base + '?week=2026-10-05')
            await wait(
                `!!document.querySelector('.hub-activity') && !!document.querySelector('.repository-chart button')`
            )
            await js(`document.querySelector('.hub-filter-dock').scrollIntoView({block:'center'})`)
            const glide = await js(`(${checkTypeHighlight.toString()})()`)
            writeFileSync(join(output, 'hub-type-highlight.json'), JSON.stringify(glide, null, 2))
            await checkProjectPickerPosition('hub')
            const chartButton = (name) =>
                `Array.from(document.querySelectorAll('.repository-chart button')).find(button=>button.textContent.includes(${JSON.stringify(name)}))`
            await wait(chartButton('mobile-app') + ' !== undefined')
            await js(chartButton('mobile-app') + '.click()')
            await js(chartButton('developer-docs') + '.click()')
            await wait(
                `new Set(Array.from(document.querySelectorAll('.hub-activity'), row=>row.dataset.repositoryId)).size===2 && !document.querySelector('.hub-activity[data-repository-id="sample-repo-1"]')`
            )
            await js(`document.querySelector('.project-filter').scrollIntoView({ block: 'center' })`)
            await js(`document.querySelector('.project-filter [role="combobox"]').click()`)
            await wait(`document.activeElement?.tagName==='INPUT'`)
            const selectedProjects = `document.getElementById(document.activeElement.getAttribute('aria-controls')).querySelectorAll('[aria-selected="true"]')`
            await wait(selectedProjects + '.length===2')
            await js(
                `Array.from(document.getElementById(document.activeElement.getAttribute('aria-controls')).querySelectorAll('[role="option"]')).find(row=>row.textContent==='survey-builder').click()`
            )
            await wait(selectedProjects + '.length===3')
            await new Promise((done) => setTimeout(done, 400))
            writeFileSync(join(output, 'hub-project-picker.png'), (await window.webContents.capturePage()).toPNG())
            key('Escape')
            await wait(
                `document.querySelector('.project-filter button')?.textContent.includes('+2') && document.querySelectorAll('.repository-chart [aria-pressed="true"]').length===3`
            )
            writeFileSync(join(output, 'hub-project-chip.png'), (await window.webContents.capturePage()).toPNG())
            for (const name of ['developer-docs', 'mobile-app', 'survey-builder'])
                await js(chartButton(name) + '.click()')
            await wait(`document.querySelector('.project-filter button')?.title==='All projects'`)
            // Start the scroll with focus outside the sticky filters, as after a pointer click on the legend.
            await js(chartButton('survey-builder') + '.focus({preventScroll:true})')
            // Reserve a long timeline for the scroll capture.
            await js(`document.querySelector('.hub-timeline').style.minHeight='1200px'`)
            window.setContentSize(originalSize[0], minimumHeight)
            await new Promise((done) => setTimeout(done, 500))
            writeFileSync(join(output, 'hub-filters-resting.png'), (await window.webContents.capturePage()).toPNG())
            await wait(`!!document.querySelector('.hub-header-sky canvas[data-ready]')`)
            await js(`window.skyCanvasBeforeScroll=document.querySelector('.hub-header-sky canvas')`)
            const dockGeometry = `(${measureHubDock.toString()})()`
            const sampleDock = (scrollTop) =>
                js(`(async () => {
                const dock = document.querySelector('.hub-filter-dock')
                const view = document.querySelector('.hub-scroll').firstElementChild
                const geometry = ${measureHubDock.toString()}
                const measure = () => ({ ...geometry(), scroll: view.scrollTop, pinned: dock.hasAttribute('data-stuck') })
                const frames = [measure()]
                ${scrollTop === undefined ? '' : `view.scrollTop = ${scrollTop}`}
                const until = performance.now() + 1000
                do {
                    await new Promise(requestAnimationFrame)
                    frames.push(measure())
                } while (performance.now() < until)
                return frames
            })()`)
            const alignment = await js(`(()=>{
                const box = selector => document.querySelector(selector).getBoundingClientRect();
                const projectIcon = box('.project-filter svg.lucide-chevron-down');
                const label = [...document.querySelectorAll('.project-filter button[role="combobox"] span')].find(n=>!n.childElementCount && n.textContent==='All projects');
                return {
                    titleOffset: box('.hub-section-heading h2').left - box('.hub-day-date').left,
                    scopeEnd: box('.hub-filter-dock').right - box('.project-filter').right,
                    labelGap: projectIcon.left - label.getBoundingClientRect().right,
                    labelInset: label.getBoundingClientRect().left - box('.project-filter button[role="combobox"]').left,
                    firstInset: box('.hub-filter-chip').left - box('.hub-section-heading h2').left
                };
            })()`)
            writeFileSync(join(output, 'hub-alignment.json'), JSON.stringify(alignment, null, 2))
            if (
                Math.abs(alignment.titleOffset) > 1 ||
                Math.abs(alignment.scopeEnd) > 1 ||
                Math.abs(alignment.labelInset - 14) > 1 ||
                alignment.labelGap < 4 ||
                alignment.labelGap > 12 ||
                Math.abs(alignment.firstInset) > 1
            )
                throw new Error(
                    'Hub heading, project label gap, trailing chevrons or filter inset moved out of alignment'
                )
            const pinning = sampleDock()
            await js(
                `(()=>{const v=document.querySelector('.hub-scroll').firstElementChild;v.scrollTop+=document.querySelector('.hub-filter-sentinel').getBoundingClientRect().top-v.getBoundingClientRect().top+20})()`
            )
            await wait(`document.querySelector('.hub-filter-dock').hasAttribute('data-stuck')`)
            const frames = await pinning
            const rest = frames[0]
            const moving = frames.find((f) => ['x', 'typesX', 'scopeX'].some((k) => Math.abs(f[k] - rest[k]) > 0.02))
            if (!moving || moving.x <= rest.x || moving.typesX <= rest.typesX || moving.scopeX >= rest.scopeX)
                throw new Error('Glass and both controls must glide together from the first moving frame')
            const pinned = await js(`(()=>{
                const box = sel => document.querySelector(sel).getBoundingClientRect()
                const strip = document.querySelector('.hub-filter-row')
                const row = strip.querySelector('.activity-filter-viewport')
                const divider = getComputedStyle(strip.querySelector('.hub-filter-scope'), '::before')
                return {...${dockGeometry},
                    overflow: row.scrollWidth - row.clientWidth,
                    arrows: strip.querySelectorAll('.activity-filter-arrow').length,
                    scrollbar: strip.querySelector('[data-axis="x"]').checkVisibility(),
                    divider: divider.opacity === '1' && divider.width === '1px',
                    opacity: getComputedStyle(document.querySelector('.hub-filter-glass')).opacity,
                    clearance: parseFloat(getComputedStyle(document.querySelector('.hub-scroll').firstElementChild).scrollPaddingBlockStart),
                    bottom: box('.hub-filter-glass').bottom-box('.hub-scroll').top}
            })()`)
            writeFileSync(join(output, 'hub-dock-geometry.json'), JSON.stringify(pinned, null, 2))
            if (
                Math.abs(pinned.leftGap - pinned.rightGap) > 1 ||
                pinned.overflow !== 0 ||
                pinned.arrows !== 0 ||
                pinned.scrollbar ||
                !pinned.divider ||
                Math.abs(pinned.start - 5) > 1 ||
                Math.abs(pinned.end - 5) > 1 ||
                Math.abs(pinned.gap - 8) > 1 ||
                pinned.opacity !== '1' ||
                pinned.clearance !== 53 ||
                Math.abs(pinned.clearance - pinned.bottom) > 1
            )
                throw new Error(
                    'Pinned filters missed the optical center, chip spacing or focus clearance: ' +
                        JSON.stringify(pinned)
                )
            const pinnedTop = await js(`document.querySelector('.hub-filter-chip').focus({preventScroll:true});
                document.querySelector('.hub-scroll').firstElementChild.scrollTop`)
            key('Tab')
            await wait(`document.activeElement === document.querySelectorAll('.hub-filter-chip')[1]`)
            const afterTab = await js(`({pinned: !!document.querySelector('.hub-filter-dock[data-stuck]'),
                scrollTop: document.querySelector('.hub-scroll').firstElementChild.scrollTop})`)
            if (!afterTab.pinned || Math.abs(afterTab.scrollTop - pinnedTop) >= 1)
                throw new Error(
                    'Tab within the dock moved the weekly overview: ' + JSON.stringify({ pinnedTop, afterTab })
                )
            await js(`document.querySelector('.project-filter button[role="combobox"]').click()`)
            await wait(`!!document.querySelector('.project-chip[data-floating][data-open] [role="option"]')`)
            await js(`Array.from(document.querySelectorAll('.project-chip[data-floating] [role="option"]'))
                .find(option => option.textContent === 'developer-docs').click()`)
            await wait(
                `document.querySelector('.project-chip[data-floating] [aria-selected="true"]')?.textContent === 'developer-docs'`
            )
            const resizeOnClose = sampleDock()
            key('Escape')
            const resize = await resizeOnClose
            const widths = resize.map((frame) => frame.width)
            writeFileSync(join(output, 'hub-filter-label-change.json'), JSON.stringify(resize, null, 2))
            if (
                resize.some((f) => Math.abs(f.leftGap - f.rightGap) > 1) ||
                !widths.some((width) => width > Number(widths[0]) + 0.5 && width < widths.at(-1) - 0.5)
            )
                throw new Error(
                    'The glass must stay optically centered at intermediate widths through picker dismissal'
                )
            await js(chartButton('developer-docs') + '.click()')
            await wait(`document.querySelector('.project-filter button')?.title==='All projects'`)
            const interruptScroll = async (pickDay) => {
                await js(`(() => {
                    const view = document.querySelector('.hub-scroll').firstElementChild
                    view.scrollTop += document.querySelector('.hub-filter-sentinel').getBoundingClientRect().top -
                        view.getBoundingClientRect().top - ${pickDay ? 72 : 20}
                    view.scrollTop = Math.round(view.scrollTop / 4) * 4
                })()`)
                await wait(`!${dockGeometry}.typesX && !document.querySelector('.hub-filter-dock[data-stuck]')`)
                const picker = pickDay ? '.activity-day-filter' : '.project-filter'
                await js(`document.querySelector('${picker} button[role="combobox"]').click()`)
                await wait(`!!document.querySelector('[data-floating][data-open] [role="option"]')`)
                await new Promise((done) => setTimeout(done, 500))
                const observation = await js(`(${scrollPastDock.toString()})(${pickDay}, ${measureHubDock.toString()})`)
                const scenario = pickDay ? 'pick-scroll' : 'scroll-dismiss'
                writeFileSync(join(output, `hub-${scenario}-frames.json`), JSON.stringify(observation, null, 2))
                const { frames, settled, pinned } = observation
                const closing = frames.filter((f) => !f.open && f.floating)
                const firstClosed = frames.find((f) => !f.open)
                if (
                    !pinned ||
                    frames.at(-1).floating ||
                    frames.at(-1).scroll < 220 ||
                    frames[0].anchorY - frames.at(-1).anchorY < (pickDay ? 20 : 3) ||
                    !closing.some((f) => f.glassX > 0.5 && f.glassX < settled.x - 0.5) ||
                    !closing.some((f) => f.scroll > 20 && f.delay === '0s') ||
                    closing.some((f) => f.delay === '0s' && f.materialDelay > 0) ||
                    frames.some((f) => Math.abs(f.yError) > 2 || (!f.open && Math.abs(f.edgeError) > 2)) ||
                    (!pickDay && (!firstClosed || firstClosed.scroll <= 20 || frames.some((f) => f.triggerFocused))) ||
                    Math.abs(settled.leftGap - settled.rightGap) > 1 ||
                    Math.abs(settled.gap - 8) > 0.1
                )
                    throw new Error(
                        `Dock or picker lost its anchor during ${scenario}. See hub-${scenario}-frames.json`
                    )
            }
            await interruptScroll(true)
            const dayLabel = await js(
                `(() => {
                    const trigger = document.querySelector('.hub-filters .activity-day-filter [role="combobox"]')
                    const label = [...trigger.querySelectorAll('span')].find(node => !node.children.length && node.textContent === 'Wed, Oct 7')
                    if (!label) return null
                    const box = label.getBoundingClientRect()
                    const chevron = trigger.parentElement.querySelector('.lucide-chevron-down').getBoundingClientRect()
                    return { text: label.textContent, width: label.clientWidth, fullWidth: label.scrollWidth,
                        inset: box.left - trigger.getBoundingClientRect().left, gap: chevron.left - box.right }
                })()`
            )
            writeFileSync(join(output, 'hub-day-label.json'), JSON.stringify(dayLabel, null, 2))
            if (
                !dayLabel ||
                Number(dayLabel.fullWidth) > Number(dayLabel.width) + 1 ||
                Math.abs(dayLabel.inset - 14) > 1 ||
                Math.abs(dayLabel.gap - 8) > 1
            )
                throw new Error('Selected day must show the short weekday and date with the original chip padding')
            writeFileSync(join(output, 'hub-filters-docked.png'), (await window.webContents.capturePage()).toPNG())
            const reachability = await js(`(async()=>{
                const dock=document.querySelector('.hub-filter-dock');
                const timeline=dock.closest('.hub-timeline');
                const controls=[...dock.querySelectorAll('.hub-filter-chip,button[role="combobox"]')];
                const observations=[];
                const items=dock.querySelector('.activity-filter-items')
                const intrinsic=()=>[...items.children].reduce((sum,group)=>sum+group.getBoundingClientRect().width,parseFloat(getComputedStyle(items).columnGap))
                const closeFit=Math.ceil(intrinsic())+3;
                for(const width of [320,480,640,660,760,closeFit]) {
                    if(width===closeFit) dock.style.width=width+'px';
                    else timeline.style.width=width+'px';
                    await new Promise(resolve=>setTimeout(resolve,120));
                    const centers=controls.map(control=>{const r=control.getBoundingClientRect();return r.y+r.height/2});
                    const row=dock.querySelector('.activity-filter-viewport');
                    const arrows=!!dock.querySelector('.activity-filter-arrow');
                    const overflow=row.scrollWidth>row.clientWidth+1;
                    let reachable=true;
                    for(const control of controls) {
                        control.focus();
                        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                        const r=control.getBoundingClientRect();
                        const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
                        reachable &&= r.width>0 && control.contains(hit);
                    }
                    const typePadding=parseFloat(getComputedStyle(controls[0]).paddingInlineStart);
                    const groupGap=parseFloat(getComputedStyle(dock.querySelector('.hub-filter-types')).columnGap);
                    observations.push({width,timelineWidth:timeline.clientWidth,arrows,overflow,fits:intrinsic()<=row.clientWidth,reachable,typePadding,groupGap,rowSpread:Math.max(...centers)-Math.min(...centers)});
                }
                timeline.style.width='';dock.style.width='';
                return observations;
            })()`)
            writeFileSync(join(output, 'hub-filter-reachability.json'), JSON.stringify(reachability, null, 2))
            if (
                reachability.some(
                    (value) =>
                        !value.reachable ||
                        value.arrows !== value.overflow ||
                        (value.fits && value.overflow) ||
                        value.rowSpread > 1 ||
                        (value.width === 320 && !value.overflow) ||
                        value.groupGap !== 6 ||
                        value.typePadding !== (value.timelineWidth <= 375 ? 4 : value.timelineWidth <= 620 ? 8 : 12) ||
                        (value.width >= 660 && value.overflow)
                )
            )
                throw new Error(
                    'Hub filters must stay on one row and reveal every control, with scroll arrows only on overflow'
                )
            await js(`document.querySelector('.hub-filter-dock').style.width='320px'`)
            await new Promise((done) => setTimeout(done, 300))
            const chipPoint = await js(`(() => {
                document.querySelector('.hub-filter-row .activity-filter-viewport').scrollLeft = 0
                const chip = document.querySelector('.hub-filter-chip'), r = chip.getBoundingClientRect()
                return {x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom - 3)}
            })()`)
            await wait(`getComputedStyle(document.querySelector('.hub-filter-row [data-axis="x"]')).opacity === '0'`)
            window.webContents.sendInputEvent({ type: 'mouseMove', ...chipPoint })
            await new Promise((done) => setTimeout(done, 900))
            if (
                !(await js(
                    `getComputedStyle(document.querySelector('.hub-filter-row [data-axis="x"]')).opacity === '0'`
                ))
            )
                throw new Error('Hovering a Hub chip revealed the horizontal scrollbar')
            writeFileSync(
                join(output, 'hub-filters-docked-overflow.png'),
                (await window.webContents.capturePage()).toPNG()
            )
            await js(`document.querySelector('.hub-scroll').firstElementChild.scrollTop=0`)
            await wait(`!document.querySelector('.hub-filter-dock').hasAttribute('data-stuck')`)
            await wait(`!!document.querySelector('.hub-header-sky canvas[data-ready]')`)
            const skyResume = await js(
                `({retainedCanvas:window.skyCanvasBeforeScroll===document.querySelector('.hub-header-sky canvas')})`
            )
            writeFileSync(join(output, 'sky-scroll-resume.json'), JSON.stringify(skyResume, null, 2))
            if (!skyResume.retainedCanvas) throw new Error('Sky scroll return recreated the WebGL canvas')
            await js(`document.querySelector('.hub-filter-dock').style.width=''`)
            await interruptScroll(false)
            window.webContents.debugger.attach()
            try {
                await window.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
                    features: [
                        { name: 'prefers-reduced-motion', value: 'reduce' },
                        { name: 'prefers-reduced-transparency', value: 'reduce' }
                    ]
                })
                // Let the media change reach React and its new intersection observer before scrolling.
                await wait(`matchMedia('(prefers-reduced-motion: reduce)').matches &&
                    matchMedia('(prefers-reduced-transparency: reduce)').matches &&
                    getComputedStyle(document.querySelector('.hub-filter-glass')).backdropFilter === 'none'`)
                await js(`new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))`)
                const dockedInset = (await js(dockGeometry)).typesX
                if (dockedInset <= 0.1) throw new Error('The reduced-motion check must start with the filters pinned')
                const reduced = {}
                for (const [direction, scrollTop, endpoint] of [
                    ['release', 0, 0],
                    ['pin', 900, dockedInset]
                ]) {
                    const frames = await sampleDock(scrollTop)
                    const insets = frames.map((f) => f.typesX)
                    reduced[direction] = insets
                    if (
                        frames.at(-1).pinned !== (direction === 'pin') ||
                        Math.abs(insets.at(-1) - endpoint) > 0.1 ||
                        insets.some((x) => Math.min(Math.abs(x), Math.abs(x - dockedInset)) > 0.1)
                    ) {
                        writeFileSync(
                            join(output, 'hub-reduced-failure.json'),
                            JSON.stringify({ direction, endpoint, frames }, null, 2)
                        )
                        throw new Error(
                            `Reduced motion must snap to the ${direction} endpoint. See hub-reduced-failure.json`
                        )
                    }
                }
                reduced.blur = await js(`getComputedStyle(document.querySelector('.hub-filter-glass')).backdropFilter`)
                if (reduced.blur !== 'none') throw new Error('Reduced transparency retained the glass blur')
                writeFileSync(join(output, 'hub-reduced-preferences.json'), JSON.stringify(reduced, null, 2))
            } finally {
                window.webContents.debugger.detach()
            }
            // Restore the full, naturally sized timeline so selecting one project clamps real native scrolling.
            await js(`document.querySelector('.activity-day-filter [role="combobox"]').click()`)
            await wait(`!!document.querySelector('[data-floating][data-open]')`)
            await js(
                `Array.from(document.querySelectorAll('[data-floating] [role="option"]')).find(n => n.textContent === 'All days').click()`
            )
            await wait(`!document.querySelector('[data-floating]')`)
            await js(`document.querySelector('.hub-timeline').style.minHeight = ''
                const clampView = document.querySelector('.hub-scroll').firstElementChild
                clampView.scrollTop = clampView.scrollHeight`)
            await wait(`document.querySelector('.hub-filter-dock[data-stuck]') !== null`)
            await js(`document.querySelector('.project-filter [role="combobox"]').click()`)
            await wait(`document.activeElement?.matches('[data-floating] input')`)
            const clamp = await js(`(async () => {
                const view = document.querySelector('.hub-scroll').firstElementChild
                const popup = document.querySelector('[data-floating][data-open]')
                const option = [...popup.querySelectorAll('[role="option"]')].find(n => n.textContent === 'developer-docs')
                const before = { top: view.scrollTop, height: view.scrollHeight }
                option.click()
                const until = performance.now() + 500
                do { await new Promise(requestAnimationFrame) } while (performance.now() < until)
                return { before, top: view.scrollTop, height: view.scrollHeight, max: view.scrollHeight - view.clientHeight,
                    open: popup.isConnected && popup.hasAttribute('data-open'), selected: option.getAttribute('aria-selected'),
                    focused: document.activeElement === popup.querySelector('input') }
            })()`)
            writeFileSync(join(output, 'hub-project-scroll-clamp.json'), JSON.stringify(clamp, null, 2))
            if (
                clamp.before.top - clamp.top <= 20 ||
                clamp.height >= clamp.before.height ||
                Math.abs(clamp.top - clamp.max) > 1 ||
                !clamp.open ||
                !clamp.focused ||
                clamp.selected !== 'true'
            )
                throw new Error(
                    'Narrowing Projects must clamp page scroll and keep search open: ' + JSON.stringify(clamp)
                )
            key('Escape')
            await wait(`!document.querySelector('[data-floating]')`)
            await js(chartButton('developer-docs') + '.click()')
            await wait(`document.querySelector('.project-filter button')?.title==='All projects'`)
            // Let the sentinel re-enter the viewport before moving it below the scroll root.
            // Otherwise the reset itself can skip both observer thresholds.
            await js(`document.querySelector('.hub-timeline').style.minHeight='1200px'
                document.querySelector('.hub-scroll').firstElementChild.scrollTop=0`)
            await wait(`document.querySelector('.hub-scroll').firstElementChild.scrollTop===0 &&
                !document.querySelector('.hub-filter-dock[data-stuck]')`)
            await js(`Object.assign(document.querySelector('.hub-timeline').style, {
                marginBlockStart:'100vh', width:'320px'
            }); true`)
            await wait(`!document.querySelector('.hub-filter-dock[data-stuck]') &&
                !!document.querySelector('.hub-filter-dock .activity-filter-arrow')`)
            await js(`(()=>{const v=document.querySelector('.hub-scroll').firstElementChild
                const top=document.querySelector('.hub-filter-sentinel').getBoundingClientRect().top
                if(top<=v.getBoundingClientRect().bottom) throw new Error('The jump must start with the sentinel below the viewport')
                v.scrollTop+=top-v.getBoundingClientRect().top+120})()`)
            await wait(
                `document.querySelector('.hub-filter-dock').hasAttribute('data-stuck') && !!document.querySelector('.hub-filter-row .activity-filter-arrow')`
            )
            const overflow = await js(`({... ${dockGeometry}, divider:
                getComputedStyle(document.querySelector('.hub-filter-scope'), '::before').content})`)
            if (
                Math.abs(overflow.x) > 0.1 ||
                Math.abs(overflow.width - overflow.columnWidth) > 0.1 ||
                overflow.divider !== 'none'
            )
                throw new Error('Overflow must use the entire column and hide the divider: ' + JSON.stringify(overflow))
            writeFileSync(join(output, 'hub-overflow-geometry.json'), JSON.stringify(overflow, null, 2))
            writeFileSync(join(output, 'journey.json'), JSON.stringify(result, null, 2))
            console.info(JSON.stringify(result))
            window.close()
        } catch (error) {
            console.error(error)
            writeFileSync(
                join(output, 'journey.json'),
                JSON.stringify({ passed: false, error: String(error) }, null, 2)
            )
            writeFileSync(
                join(output, 'focus-diagnostic.json'),
                JSON.stringify(
                    await js(
                        `({active:document.activeElement?.outerHTML, width:innerWidth, height:innerHeight,
                            scroll:document.querySelector('.hub-scroll')?.firstElementChild?.scrollTop,
                            pinned:!!document.querySelector('.hub-filter-dock[data-stuck]'),
                            sentinel:document.querySelector('.hub-filter-sentinel')?.getBoundingClientRect().top,
                            arrows:document.querySelectorAll('.hub-filter-dock .activity-filter-arrow').length,
                            controls:Array.from(document.querySelectorAll('[role="combobox"]')).map(n=>({name:n.getAttribute('aria-labelledby'),expanded:n.getAttribute('aria-expanded'),title:n.title,focused:n===document.activeElement, inToolbar:!!n.closest('.activity-filter-strip')}))})`
                    ),
                    null,
                    2
                )
            )
            writeFileSync(join(output, 'failure.png'), (await window.webContents.capturePage()).toPNG())
            finishSmoke(false)
        }
    })
})
setTimeout(() => {
    console.error('Activity filter smoke test timed out')
    finishSmoke(false)
}, 90000).unref()
const { sampleState } = await tsImport('../tests/workspace-fixture.ts', import.meta.url)
const fixture = sampleState('2026-10-05')
for (let index = 0; index < 1024; index++) {
    fixture.activities.push({
        ...fixture.activities[0],
        id: `volume:${index}`,
        sha: index.toString(16).padStart(40, '0'),
        date: '2026-10-12T12:00:00Z',
        files: []
    })
}
await seedJournal(directory, fixture)
await import(pathToFileURL(resolve('out/main/index.js')).href)
