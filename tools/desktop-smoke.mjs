import { resizeToMinimum, waitForRenderer, waitForDiffLine } from './wait-for-renderer.mjs'
import { finishSmoke } from './smoke-exit.mjs'
import { tsImport } from 'tsx/esm/api'
import { journalFixtureBackup } from './seed-journal.mjs'
import { app, BrowserWindow, dialog, nativeTheme } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const directory = process.env.GITORIAN_VERIFY_STATE
    ? join(process.env.GITORIAN_VERIFY_STATE, 'profile')
    : process.env.GITORIAN_SMOKE_PROFILE
app.setPath('userData', directory)
const { sampleState } = await tsImport('../tests/workspace-fixture.ts', import.meta.url)
const fixtureBackup = join(directory, 'workspace-fixture.json')
mkdirSync(directory, { recursive: true })
writeFileSync(fixtureBackup, journalFixtureBackup(sampleState('2026-10-05')))
async function restoreWorkspaceFixture(window) {
    const picker = dialog.showOpenDialog
    const confirm = dialog.showMessageBox
    try {
        dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [fixtureBackup] })
        dialog.showMessageBox = () => Promise.resolve({ response: 1, checkboxChecked: false })
        await window.webContents.executeJavaScript("window.journal.invoke({ type: 'import' })")
    } finally {
        dialog.showOpenDialog = picker
        dialog.showMessageBox = confirm
    }
}
const repositoryFolder = join(directory, 'repositories')
for (const name of process.env.INSPECTOR_TABS_ONLY === '1' ? [] : ['first-project', 'second-project']) {
    const path = join(repositoryFolder, name)
    mkdirSync(path, { recursive: true })
    for (const args of [
        ['init', '-b', 'main'],
        ['config', 'user.name', 'Smoke author'],
        ['config', 'user.email', 'smoke@example.com'],
        ['commit', '--allow-empty', '-m', 'Initial work'],
        ['branch', 'feature']
    ])
        execFileSync('git', args, { cwd: path, windowsHide: true, stdio: 'ignore' })
    if (name === 'first-project') {
        for (let index = 0; index < 20; index++) writeFileSync(join(path, `file-${index}.txt`), 'before\n')
        execFileSync('git', ['add', '.'], { cwd: path, windowsHide: true, stdio: 'ignore' })
        execFileSync('git', ['commit', '-m', 'Baseline files'], { cwd: path, windowsHide: true, stdio: 'ignore' })
        for (let index = 0; index < 20; index++) writeFileSync(join(path, `file-${index}.txt`), 'after\n')
        writeFileSync(join(path, 'added.txt'), 'new\n')
        execFileSync('git', ['add', '.'], { cwd: path, windowsHide: true, stdio: 'ignore' })
        execFileSync('git', ['commit', '-m', 'File filter animation fixture'], {
            cwd: path,
            windowsHide: true,
            stdio: 'ignore'
        })
    }
}
const pause = (milliseconds) => new Promise((done) => setTimeout(done, milliseconds))
async function checkImportSelection(until) {
    const review = document.querySelector('.repository-import-review')
    const search = review.querySelector('input[type="search"]')
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setValue.call(search, 'no-matching-checkout')
    search.dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => review.querySelector('h3'), 'the empty repository search')
    const heading = review.querySelector('h3').getBoundingClientRect()
    const description = review.querySelector('p').getBoundingClientRect()
    const offset = heading.left - description.left + (heading.width - description.width) / 2
    if (Math.abs(offset) > 1 || description.top - heading.bottom < 4)
        throw new Error('The empty search description must be centered below its heading')
    review.querySelector('[aria-label="Clear search"]').click()
    await until(() => review.querySelector('.repository-import-row'), 'clearing the repository search')
    const row = review.querySelector('.repository-import-row')
    const checkbox = row.querySelector('[role="checkbox"]')
    const bounds = row.getBoundingClientRect()
    document.elementFromPoint(bounds.right - 12, bounds.top + bounds.height / 2).click()
    await until(() => checkbox.getAttribute('aria-checked') === 'false', 'clicking the end of an import row')
    checkbox.click()
    await until(() => checkbox.getAttribute('aria-checked') === 'true', 'reselecting a repository by checkbox')
}
const tabEvidence = process.env.GITORIAN_VERIFY_OUTPUT
const tabObservations = []
async function checkInspectorTabs(window, surface) {
    let passed = true
    for (const [value, keyboard] of [
        ['diff', false],
        ['related', true],
        ['details', false]
    ]) {
        const selector = `.ws-inspector [role="tab"][data-value="${value}"]`
        const point = await window.webContents.executeJavaScript(`(() => {
            const rect = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
            return {x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2)}
        })()`)
        if (keyboard) {
            window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Right' })
            window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Right' })
        } else {
            window.webContents.sendInputEvent({ type: 'mouseDown', ...point, button: 'left', clickCount: 1 })
            window.webContents.sendInputEvent({ type: 'mouseUp', ...point, button: 'left', clickCount: 1 })
        }
        if (value === 'diff') await waitForDiffLine(window, 'BASE_DELAY_MS')
        await pause(650)
        const observation = await window.webContents.executeJavaScript(`(() => {
            const tab = document.querySelector(${JSON.stringify(selector)})
            const indicator = tab.querySelector('[aria-hidden="true"]')
            const rect = indicator?.getBoundingClientRect()
            const bounds = tab.getBoundingClientRect()
            return {selected: tab.getAttribute('aria-selected'), height: rect?.height,
                visible: bounds.width > 0 && bounds.height > 0 && bounds.left >= 0 && bounds.top >= 0 &&
                    bounds.right <= innerWidth && bounds.bottom <= innerHeight,
                viewport: innerWidth,
                bottom: rect?.bottom, tabBottom: bounds.bottom, width: rect?.width,
                tabWidth: bounds.width, focusVisible: tab.matches(':focus-visible'),
                background: getComputedStyle(tab).backgroundColor,
                indicatorStyle: indicator?.getAttribute('style')}
        })()`)
        tabObservations.push({ surface, value, keyboard, ...observation })
        writeFileSync(join(tabEvidence, 'actions.json'), JSON.stringify(tabObservations, null, 2))
        writeFileSync(join(tabEvidence, `${surface}-${value}.png`), (await window.webContents.capturePage()).toPNG())
        passed &&=
            observation.selected === 'true' &&
            observation.visible &&
            Math.abs(observation.height - 2) < 0.5 &&
            Math.abs(observation.bottom - observation.tabBottom) < 1 &&
            Math.abs(observation.width - observation.tabWidth) < 1 &&
            observation.background === 'rgba(0, 0, 0, 0)'
    }
    console.info(JSON.stringify({ surface, underlineTabs: passed, evidence: tabEvidence }))
    return passed
}
const waitForElement = (window, selector) =>
    window.webContents.executeJavaScript(
        `(${waitForRenderer})(() => document.querySelector(${JSON.stringify(selector)}), ${JSON.stringify(selector)})`
    )
const waitForSave = (window) =>
    window.webContents.executeJavaScript(
        `(${waitForRenderer})(() => document.querySelector('.ws-writing-footer [role="status"]')?.textContent.includes('Saved on this device'), 'the draft save acknowledgement')`
    )
let checking = false
app.on('browser-window-created', (_, window) => {
    if (process.env.INSPECTOR_TABS_ONLY !== '1') window.show = () => window.hide()
    window.webContents.setBackgroundThrottling(false)
    window.webContents.on('console-message', (event) => {
        if (event.level === 'error') console.error(event.message)
    })
    window.webContents.once('did-finish-load', async () => {
        if (checking || window.webContents.getURL().includes('reference=')) return
        checking = true
        let passed = false
        try {
            await pause(600)
            if (process.env.INSPECTOR_TABS_ONLY === '1') {
                const base = window.webContents.getURL().split('?')[0]
                await restoreWorkspaceFixture(window)
                await window.loadURL(base + '?workspace=true&week=2026-10-05')
                await waitForElement(window, '.ws-activity-row')
                await window.webContents.executeJavaScript("document.querySelector('.ws-activity-row').click()")
                await waitForElement(window, '[aria-label="Pop out diff"]')
                const detailsFirst = (target) =>
                    target.webContents.executeJavaScript(`(() => {
                    const tabs = Array.from(document.querySelectorAll('.ws-inspector [role="tab"]'))
                    return tabs.map(tab => tab.dataset.value).join(',') === 'details,diff,related' &&
                        tabs[0].getAttribute('aria-selected') === 'true' &&
                        !!document.querySelector('.ws-details-content')
                })()`)
                const workspaceDefaultsToDetails = await detailsFirst(window)
                writeFileSync(
                    join(tabEvidence, 'workspace-initial-details.png'),
                    (await window.webContents.capturePage()).toPNG()
                )
                nativeTheme.themeSource = 'dark'
                const docked = await checkInspectorTabs(window, 'docked-dark')
                await window.webContents.executeJavaScript(
                    `document.querySelector('[aria-label="Pop out diff"]').click()`
                )
                await pause(600)
                const reference = BrowserWindow.getAllWindows().find((candidate) =>
                    candidate.webContents.getURL().includes('reference=activity')
                )
                if (!reference) throw new Error('The native diff window did not open')
                await waitForElement(reference, '[aria-label="Dock back to workspace"]')
                const referenceDefaultsToDetails = await detailsFirst(reference)
                const referenceIsReadOnly = await reference.webContents.executeJavaScript(`(async () => {
                    if (!document.querySelector('.ws-reference') || document.querySelector('.ws-inspector-footer, .ws-reference-note')) return false
                    try { await window.journal.invoke({type:'newDraft',week:'2026-10-05'}); return false }
                    catch(error) { return String(error).includes('read-only') }
                })()`)
                writeFileSync(
                    join(tabEvidence, 'reference-initial-details.png'),
                    (await reference.webContents.capturePage()).toPNG()
                )
                let detached = await checkInspectorTabs(reference, 'reference-dark')
                await resizeToMinimum(reference)
                nativeTheme.themeSource = 'light'
                // Exercise retained light tokens explicitly without changing startup policy.
                await reference.webContents.executeJavaScript(`document.documentElement.dataset.theme='light'`)
                detached = (await checkInspectorTabs(reference, 'reference-light')) && detached
                await reference.webContents.executeJavaScript(
                    `document.querySelector('[aria-label="Dock back to workspace"]').click()`
                )
                await pause(250)
                passed =
                    docked &&
                    detached &&
                    workspaceDefaultsToDetails &&
                    referenceDefaultsToDetails &&
                    referenceIsReadOnly &&
                    reference.isDestroyed() &&
                    (await window.webContents.executeJavaScript(
                        `!!document.querySelector('[aria-label="Pop out diff"]')`
                    ))
                writeFileSync(
                    join(tabEvidence, 'journey.json'),
                    JSON.stringify({
                        workspaceDefaultsToDetails,
                        referenceDefaultsToDetails,
                        referenceIsReadOnly,
                        docked,
                        detached,
                        passed,
                        evidence: tabEvidence
                    })
                )
                console.info(JSON.stringify({ docked, detached, passed, evidence: tabEvidence }))
                finishSmoke(passed)
                return
            }
            await waitForElement(window, '[aria-label="Dismiss setup"]')
            await window.webContents.executeJavaScript(`document.querySelector('[aria-label="Dismiss setup"]').click()`)
            await waitForElement(window, '.hub-overview-panel')
            const originalFolderPicker = dialog.showOpenDialog
            dialog.showOpenDialog = () =>
                new Promise((resolve) =>
                    setTimeout(() => resolve({ canceled: false, filePaths: [repositoryFolder] }), 650)
                )
            const settingsResult = await window.webContents.executeJavaScript(`(async () => {
                const until = ${waitForRenderer}
                document.querySelector('[aria-label="Open settings"]').click()
                await new Promise(resolve => setTimeout(resolve, 150))
                const importProgress=[]
                const unsubscribeImport=window.journal.onRepositoryImportProgress(update=>importProgress.push(update))
                const settingsScrollArea = !!document.querySelector('.settings-scroll [role="region"][aria-label="Settings content"]')
                const settingsDialog = document.querySelector('.settings')
                const addRepositories = Array.from(settingsDialog.querySelectorAll('button')).find(button => button.textContent.includes('Add repositories from folder'))
                addRepositories.click()
                await new Promise(resolve=>setTimeout(resolve,300))
                const importWaitsForSelection = !document.querySelector('.repository-import-review') && addRepositories.checkVisibility({visibilityProperty:true})
                await until(() => document.querySelector('.repository-import-row'), 'folder scan to complete')
                const importLabelVisible = settingsDialog.querySelector('[role="heading"],h2')?.textContent.includes('Import repositories') &&
                    settingsDialog.querySelector('.repository-import-row') && document.querySelectorAll('[role="dialog"]').length===1
                if ((await window.journal.invoke({type:'state'})).state.repositories.length) throw new Error('Scan imported repositories before confirmation')
                await (${checkImportSelection})(until)
                Array.from(document.querySelectorAll('.repository-import-footer button')).find(button=>button.textContent==='Import 2 repositories').click()
                for (let attempt=0;attempt<30;attempt++) {
                    await new Promise(resolve => setTimeout(resolve,100))
                    if ((await window.journal.invoke({type:'state'})).state.repositories.length===2) break
                }
                const after=(await window.journal.invoke({type:'state'})).state
                const folderAddsRepositories = after.repositories.length===2 && after.repositories.every(repo=>repo.branches.includes('feature'))
                await until(() => !document.querySelector('.repository-import-review') && document.querySelectorAll('.settings-repositories li').length===2, 'return to both imported repositories')
                await new Promise(requestAnimationFrame)
                if(document.querySelector('.journal-notifications')?.innerText.includes('Import complete')) throw new Error('Successful foreground import showed a redundant toast')
                const verticalSettingsTabs = document.querySelector('.settings [role="tablist"]').getAttribute('aria-orientation')==='vertical'
                const repositoryFieldsDeferred = !document.querySelector('.settings-repository-fields')
                const folderImportProgress = importProgress.some(update=>update.stage==='selecting') && importProgress.some(update=>update.stage==='discovering') && importProgress.some(update=>update.stage==='processing'&&update.completed===2&&update.total===2)
                unsubscribeImport()
                const repositoryCards = Array.from(document.querySelectorAll('.settings-repositories li'))
                const repositoryCardPaths = repositoryCards.length===2 && repositoryCards.every((card,index)=>document.getElementById(card.querySelector('button').getAttribute('aria-describedby'))?.textContent===after.repositories[index].path)
                const firstRow=repositoryCards[0].querySelector('button')
                const hit=firstRow.getBoundingClientRect(),bounds=repositoryCards[0].closest('ul').getBoundingClientRect()
                if(Math.abs(hit.left-bounds.left)>2 || Math.abs(hit.right-bounds.right)>2 || Math.abs(hit.top-bounds.top)>2)
                    throw new Error('The clickable repository row must reach the group border')
                firstRow.click()
                await until(() => document.querySelector('.settings-repository-detail [role="switch"]:enabled'), 'the repository detail view')
                const tracking = document.querySelector('.settings-repository-detail [role="switch"]')
                const date=document.querySelector('.settings-repository-detail button[aria-haspopup="dialog"]')?.getBoundingClientRect()
                const fetchButton=Array.from(settingsDialog.querySelectorAll('button')).find(button=>button.textContent==='Fetch activity')?.getBoundingClientRect()
                if(!date || !fetchButton || Math.abs(date.top-fetchButton.top)>1) throw new Error('History date and fetch action should share a row')
                const repositoryTrackingSwitch = !!tracking && !document.querySelector('.settings textarea')
                tracking.focus()
                if (document.activeElement!==tracking) throw new Error('The tracking switch did not receive focus')
                tracking.click()
                await until(() => tracking.getAttribute('aria-checked')==='false', 'staged tracking change')
                const trackingKeepsFocus = document.activeElement===tracking && tracking.isConnected
                tracking.click()
                await until(() => tracking.getAttribute('aria-checked')==='true', 'tracking change reversed in place')
                document.querySelector('.settings-back').click()
                await until(() => document.activeElement?.classList.contains('settings-repository-trigger'), 'focus to return to the repository')
                const repositoryFocusRestored = document.activeElement.textContent === firstRow.textContent
                const selectTab = label => Array.from(document.querySelectorAll('.settings [role="tab"]')).find(tab=>tab.textContent===label).dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}))
                selectTab('Connections')
                await new Promise(resolve=>setTimeout(resolve,100))
                const actions = Array.from(document.querySelectorAll('.settings button:not(:disabled)')).filter(button=>!button.closest('[inert],[aria-hidden=true]'))
                const noDisconnectedAction = actions.some(button=>button.getAttribute('aria-label')?.startsWith('Connect ')) &&
                    !actions.some(button=>(button.getAttribute('aria-label') || button.textContent.trim()).startsWith('Disconnect'))
                selectTab('Preferences')
                await new Promise(resolve=>setTimeout(resolve,100))
                const timezoneSelect = !!document.querySelector('.settings input[role="combobox"]')
                const refreshField = document.querySelector('.settings [role="spinbutton"]')
                const previousRefresh = Number(refreshField.getAttribute('aria-valuenow'))
                document.querySelector('[aria-label="Increase Refresh interval"]').click()
                await new Promise(resolve=>setTimeout(resolve,100))
                const refreshNumberField = Number(refreshField.getAttribute('aria-valuenow'))===previousRefresh+1 && refreshField.getAttribute('aria-valuemin')==='1' && refreshField.getAttribute('aria-valuemax')==='1440'
                const refreshSwitch = document.querySelector('.settings [role="tabpanel"][data-state="active"] [role="switch"]')
                refreshSwitch.click()
                await until(() => refreshSwitch.getAttribute('aria-checked')==='false', 'background refresh off')
                refreshSwitch.click()
                await until(() => Number(document.querySelector('.settings [role="spinbutton"]').getAttribute('aria-valuenow'))===previousRefresh+1, 'previous interval restored')
                document.querySelector('.settings [aria-label="Close dialog"]').click()
                await until(() => document.querySelector('[role="alertdialog"]') && document.activeElement.textContent === 'Keep editing', 'discard confirmation with Keep editing focused')
                const confirmation=document.querySelector('[role="alertdialog"]')
                const unsavedCloseGuard=document.activeElement.textContent==='Keep editing'
                Array.from(confirmation.querySelectorAll('button')).find(button=>button.textContent==='Keep editing').click()
                await until(() => !document.querySelector('[role="alertdialog"]'), 'the discard dialog to close')
                const keepEditingPreservesChanges = !!document.querySelector('.settings') && Number(refreshField.getAttribute('aria-valuenow'))===previousRefresh+1
                document.querySelector('.settings [aria-label="Close dialog"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))
                await until(() => document.querySelector('[role="alertdialog"]'), 'Escape to reopen the discard dialog')
                const unsavedEscapeGuard=!!document.querySelector('[role="alertdialog"]')
                Array.from(document.querySelector('[role="alertdialog"]').querySelectorAll('button')).find(button=>button.textContent==='Discard changes').click()
                await new Promise(resolve=>setTimeout(resolve,200))
                const discardDoesNotSave=!document.querySelector('.settings') && (await window.journal.invoke({type:'state'})).state.settings.refreshMinutes===previousRefresh
                document.querySelector('[aria-label="Open settings"]').click()
                await new Promise(resolve=>setTimeout(resolve,100))
                document.querySelector('.settings [aria-label="Close dialog"]').click()
                await new Promise(resolve=>setTimeout(resolve,200))
                const cleanSettingsClose=!document.querySelector('.settings') && !document.querySelector('[role="alertdialog"]')
                document.querySelector('[aria-label="Open settings"]').click()
                await new Promise(resolve=>setTimeout(resolve,100))
                selectTab('Preferences')
                await new Promise(resolve=>setTimeout(resolve,100))
                const settingsViewport = document.querySelector('.settings-scroll [role="region"]')
                const beforeMenu = {height:settingsViewport.clientHeight,scroll:settingsViewport.scrollHeight,top:settingsViewport.scrollTop}
                document.querySelector('.settings input[role="combobox"]').click()
                const options = '[role="region"][aria-label="Timezone options"] [role="listbox"]'
                await until(() => document.querySelector(options), 'the timezone options list')
                const timezoneMenu = document.querySelector(options)
                const timezoneUsesOwnScrollArea = !!timezoneMenu?.closest('[role="region"][aria-label="Timezone options"]') && !document.querySelector('.settings').contains(timezoneMenu)
                const timezoneMotionOwnsAnimation = getComputedStyle(timezoneMenu.closest('[data-side]')).transitionDuration==='0s' && getComputedStyle(timezoneMenu.closest('[data-side]')).animationName==='none'
                Array.from(timezoneMenu.querySelectorAll('[role="option"]')).find(option=>option.textContent==='UTC').click()
                await new Promise(resolve=>setTimeout(resolve,100))
                const timezoneKeepsPaneSize = settingsViewport.clientHeight===beforeMenu.height && settingsViewport.scrollHeight===beforeMenu.scroll && settingsViewport.scrollTop===beforeMenu.top && document.querySelector('.settings input[role="combobox"]').getAttribute('aria-expanded')==='false'
                selectTab('Template')
                await new Promise(resolve=>setTimeout(resolve,100))
                const template=document.querySelector('.settings [role="textbox"][aria-label="Entry template"]')
                const arcTemplateEditor = !!template && !document.querySelector('.settings .editor-toolbar') && !!template.closest('.settings-template') && !!document.querySelector('[aria-label="Undo template edit"]')
                const templateTitleHasNoFormattingHint=!document.querySelector('.settings-section-heading kbd')
                if (!template) throw new Error('The Arc template editor did not open')
                template.focus()
                document.execCommand('insertHTML',false,'<h2>What changed</h2><p>Template reflection.</p>')
                template.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText'}))
                await until(() => document.querySelector('.settings-footer button')?.textContent==='Save settings', 'pending template edits')
                document.querySelector('.settings-footer button').click()
                for (let attempt=0;attempt<20;attempt++) {
                    await new Promise(resolve=>setTimeout(resolve,100))
                    if (!document.querySelector('.settings')) break
                }
                const saved=(await window.journal.invoke({type:'state'})).state
                const templateSaved = JSON.stringify(saved.settings.template).includes('Template reflection.') && saved.settings.template.content.some(node=>node.type==='heading'&&node.attrs.level===2)
                return {settingsScrollArea,folderAddsRepositories,verticalSettingsTabs,repositoryTrackingSwitch,trackingKeepsFocus,repositoryCardPaths,repositoryFocusRestored,repositoryFieldsDeferred,folderImportProgress,importWaitsForSelection,importLabelVisible,noDisconnectedAction,refreshNumberField,timezoneSelect,timezoneUsesOwnScrollArea,timezoneMotionOwnsAnimation,timezoneKeepsPaneSize,arcTemplateEditor,templateSaved,templateTitleHasNoFormattingHint,unsavedCloseGuard,keepEditingPreservesChanges,unsavedEscapeGuard,discardDoesNotSave,cleanSettingsClose}
            })()`)
            dialog.showOpenDialog = originalFolderPicker
            const result = await window.webContents.executeJavaScript(`(async () => {
                const until = ${waitForRenderer}
                const before = await window.journal.invoke({type:'state'})
                const opensOnHub = !!document.querySelector('.hub-topbar')
                const hubProjectChip=document.querySelector('.hub-filter-scope .project-filter [role="combobox"]')?.textContent.includes('All projects')
                const hubUsesArcChart=!!document.querySelector('.hub-chart [role="slider"]')
                document.querySelector('[aria-label="Refresh activity"]').click()
                await until(() => document.querySelector('.hub-activity') && !document.querySelector('[aria-label="Refresh activity"][aria-busy="true"]'), 'activity after refreshing')
                let dialogDateFormats=0
                const originalFormatter=Intl.DateTimeFormat
                Intl.DateTimeFormat=new Proxy(originalFormatter,{construct(target,args){dialogDateFormats++;return Reflect.construct(target,args)}})
                document.querySelector('.hub-activity').click()
                await new Promise(resolve=>setTimeout(resolve,300))
                Intl.DateTimeFormat=originalFormatter
                const hubDialogKeepsListIdle=dialogDateFormats<20
                const hubDialogArcScroll=!!document.querySelector('.hub-detail-dialog [role="region"][aria-label="Activity details"]')
                const hubDialogDimBackdrop=getComputedStyle(document.querySelector('[data-backdrop="dim"]')).backdropFilter==='none'
                document.querySelector('.hub-detail-dialog [aria-label="Close dialog"]').click()
                await new Promise(resolve=>setTimeout(resolve,250))
                let cachedLoadingFlash=false
                const cacheObserver=new MutationObserver(records=>{
                    for(const record of records) for(const node of record.addedNodes)
                        if(node.textContent?.includes('Loading activity details')) cachedLoadingFlash=true
                })
                cacheObserver.observe(document.body,{childList:true,subtree:true})
                document.querySelector('.hub-activity').click()
                await new Promise(resolve=>setTimeout(resolve,100))
                cacheObserver.disconnect()
                const cachedHubDetailsOpenImmediately=!!document.querySelector('.hub-detail-dialog')&&!cachedLoadingFlash
                document.querySelector('.hub-detail-dialog [aria-label="Close dialog"]').click()
                await new Promise(resolve=>setTimeout(resolve,250))
                Array.from(document.querySelectorAll('.hub-activity')).find(row=>row.textContent.includes('File filter animation fixture')).click()
                for(let attempt=0;attempt<100&&!document.querySelector('.hub-detail-file-filters [data-value="modified"]');attempt++)
                    await new Promise(resolve=>setTimeout(resolve,25))
                const filters=document.querySelector('.hub-detail-file-filters')
                filters.querySelector('[data-value="modified"]').click()
                await new Promise(resolve=>setTimeout(resolve,500))
                const filesViewport=document.querySelector('.hub-detail-viewport')
                filesViewport.scrollTop=180
                await new Promise(resolve=>setTimeout(resolve,50))
                const scrollBeforeFilter=filesViewport.scrollTop
                const rowsBeforeFilter=document.querySelectorAll('.hub-detail-files > li').length
                const indicator=()=>filters.querySelector('[class*="selection"]')
                const expectedOffset=indicator().getBoundingClientRect().top-filters.getBoundingClientRect().top
                const indicatorFrames=[]
                filters.querySelector('[data-value="added"]').click()
                const animationStart=performance.now()
                while(performance.now()-animationStart<650) {
                    await new Promise(resolve=>setTimeout(resolve,16))
                    const pill=indicator().getBoundingClientRect(),track=filters.getBoundingClientRect()
                    indicatorFrames.push(Math.abs(pill.top-track.top-expectedOffset))
                }
                const maxVerticalJump=Math.max(...indicatorFrames)
                // Hidden Electron windows may pause horizontal animation; the vertical escape remains observable.
                const hubFileFilterStaysInTrackAfterShrink=rowsBeforeFilter===20&&scrollBeforeFilter>50&&filesViewport.scrollTop<scrollBeforeFilter&&maxVerticalJump<2&&document.querySelectorAll('.hub-detail-files > li').length===1
                if(!hubFileFilterStaysInTrackAfterShrink) throw new Error(JSON.stringify({failure:'File filter indicator escapes its track when the scroll offset clamps',rowsBeforeFilter,scrollBeforeFilter,scrollAfterFilter:filesViewport.scrollTop,maxVerticalJump}))
                document.querySelector('.hub-detail-footer button').click()
                await until(() => document.querySelector('.ws-inspector') && document.querySelector('[aria-label="Journal breadcrumb"]'), 'opening the selected activity in Workspace')
                const workspaceImplemented = !!document.querySelector('.ws-frame') && document.querySelector('.writing-workspace').dataset.layout === 'three-panes' && !document.querySelector('.variant-picker')
                const noDraftCreated = (await window.journal.invoke({type:'state'})).state.drafts.length === before.state.drafts.length
                document.querySelector('[aria-label="Journal breadcrumb"] button[data-label="Hub"]').click()
                await until(() => document.querySelector('.hub-hero-action button'), 'the Hub writing action')
                const returnsToHub = !!document.querySelector('.hub-topbar')
                document.querySelector('.hub-hero-action button').click()
                await until(() => document.querySelector('[aria-label="Journal body"][contenteditable="true"]'), 'an editable draft from the Hub writing action')
                document.querySelector('[aria-label="Journal body"]').focus()
                const newEntryUsesTemplate=document.querySelector('[aria-label="Journal body"]').textContent.includes('Template reflection.') && !!document.querySelector('[aria-label="Journal body"] h2')
                return {opensOnHub,hubProjectChip,hubUsesArcChart,hubDialogKeepsListIdle,hubDialogArcScroll,hubDialogDimBackdrop,cachedHubDetailsOpenImmediately,hubFileFilterStaysInTrackAfterShrink,workspaceImplemented,noDraftCreated,returnsToHub,newEntryUsesTemplate,node:typeof require,version:before.state.version}
            })().catch(error => ({failure:String(error),stack:error.stack,text:document.body.innerText}))`)
            if ('failure' in result) throw new Error(JSON.stringify(result))
            Object.assign(result, settingsResult)
            await window.webContents.insertText('The draft survives a reload.')
            await window.webContents.executeJavaScript(
                `(${waitForRenderer})(() => document.querySelector('.ws-writing-footer [role="status"]')?.textContent.startsWith('Saving'), 'the new edit to start saving')`
            )
            await waitForSave(window)
            result.draftSaved = await window.webContents.executeJavaScript(
                `(async () => JSON.stringify((await window.journal.invoke({type:'state'})).state.drafts[0].body).includes('The draft survives a reload.'))()`
            )
            const base = window.webContents.getURL().split('?')[0]
            await window.loadURL(base + '?workspace=true')
            await waitForElement(window, '[aria-label="Journal body"]')
            result.draftRecovered = await window.webContents.executeJavaScript(
                `document.querySelector('[aria-label="Journal body"]').textContent.includes('The draft survives a reload.')`
            )
            result.disconnectedWritingReady = await window.webContents.executeJavaScript(
                `document.querySelector('[aria-label="Journal body"]').getAttribute('contenteditable') === 'true' && !document.querySelector('.ws-paper').textContent.includes('Your writing stays here.') && !document.querySelector('.ws-writing-footer').textContent.includes('Connect Notion') && !document.querySelector('.ws-publish button')`
            )
            // A newer recovery copy must win over an older backend draft, then persist.
            await window.webContents.executeJavaScript(`(async () => {
                const state = (await window.journal.invoke({type:'state'})).state
                const draft = {...state.drafts[0],updatedAt:new Date(Date.now()+1000).toISOString(),body:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Recovered an interrupted save.'}]}]}}
                localStorage.setItem('gitorian:recovery:'+(state.restoreId??'local')+':'+draft.week,JSON.stringify(draft))
            })()`)
            await window.loadURL(base + '?workspace=true')
            await waitForElement(window, '[aria-label="Journal body"]')
            await waitForSave(window)
            result.interruptedSaveRecovered = await window.webContents.executeJavaScript(
                `document.querySelector('[aria-label="Journal body"]').textContent.includes('Recovered an interrupted save.')`
            )
            await restoreWorkspaceFixture(window)
            // Keep the filtered list scrollable independently of the host display size.
            window.unmaximize()
            window.setContentSize(1400, 680)
            await window.loadURL(base + '?workspace=true&week=2026-10-05')
            await waitForElement(window, '.ws-activity-row')
            await window.webContents.executeJavaScript("document.querySelector('.ws-activity-row').click()")
            await waitForElement(window, '[aria-label="Journal body"]')
            const realDraftsBefore = await window.webContents.executeJavaScript(
                `(async () => (await window.journal.invoke({type:'state'})).state.drafts.length)()`
            )
            Object.assign(
                result,
                await window.webContents.executeJavaScript(`(async () => {
                const pause = () => new Promise(resolve => setTimeout(resolve, 180))
                const viewport = document.querySelector('[aria-label="Weekly activity list"]')
                const filter = text => Array.from(document.querySelectorAll('.ws-activity-filters button'))
                    .find(button => button.textContent.startsWith(text))
                viewport.scrollTop = viewport.scrollHeight
                await pause()
                const rows = Array.from(viewport.querySelectorAll('.activity-row'))
                const removedRow = rows.at(-2)
                if (!removedRow.textContent.includes('Commit')) throw new Error('Expected a commit hover fixture')
                removedRow.dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerType:'mouse'}))
                await pause()
                filter('Requests & reviews').click()
                await pause()
                const bounds = viewport.getBoundingClientRect()
                const content = viewport.querySelector('.activity-hover').getBoundingClientRect()
                const visibleRows = Array.from(viewport.querySelectorAll('.activity-row')).filter(row => {
                    const rect = row.getBoundingClientRect()
                    return rect.bottom > bounds.top && rect.top < bounds.bottom
                })
                const activityFilterStartsAtTop = viewport.scrollTop === 0 && visibleRows.length > 0
                const padding = parseFloat(getComputedStyle(viewport).paddingBottom)
                const activityHoverCannotExtendScroll = viewport.scrollHeight <= Math.max(viewport.clientHeight, content.height + padding) + 1
                viewport.scrollTop = 100
                const offset = viewport.scrollTop
                if (offset === 0) throw new Error('Expected a scrollable PR fixture')
                filter('Requests & reviews').click()
                await pause()
                const activityUnchangedFilterKeepsScroll = viewport.scrollTop === offset
                document.querySelector('[aria-label="Refresh activity"]').click()
                await pause()
                const activityRefreshKeepsScroll = viewport.scrollTop === offset
                filter('All').click()
                await pause()
                return {activityFilterStartsAtTop, activityHoverCannotExtendScroll, activityUnchangedFilterKeepsScroll, activityRefreshKeepsScroll}
            })()`)
            )
            result.summaryDismissesOutsideChart = await window.webContents.executeJavaScript(`(async () => {
                const slider = document.querySelector('.ws-week-chart [role="slider"]')
                const rect = slider.getBoundingClientRect()
                slider.dispatchEvent(new PointerEvent('pointermove', {bubbles:true,pointerType:'mouse',clientX:rect.left+rect.width*2.5/7,clientY:rect.top+18}))
                await new Promise(resolve => setTimeout(resolve, 80))
                const card = document.querySelector('.activity-day-popover[data-state="open"]')
                if (!card) throw new Error('Chart summary did not open')
                slider.dispatchEvent(new PointerEvent('pointerout', {bubbles:true,pointerType:'mouse',relatedTarget:null}))
                await new Promise(resolve => setTimeout(resolve, 40))
                // Enter from outside the chart, as when crossing the gap to the card.
                card.dispatchEvent(new PointerEvent('pointerover', {bubbles:true,pointerType:'mouse',relatedTarget:null}))
                await new Promise(resolve => setTimeout(resolve, 400))
                return !document.querySelector('.activity-day-popover[data-state="open"]')
            })()`)
            // Detached tabs and read-only access are covered by the inspector-tabs journey.
            await waitForElement(window, '.ws-inspector-footer button:not(:disabled)')
            result.citationInDraft = await window.webContents.executeJavaScript(`(async () => {
                const title = document.querySelector('.ws-activity-row[aria-pressed=true] .activity-row-title').textContent.trim()
                document.querySelector('.ws-inspector-footer button').click()
                await (${waitForRenderer})(() => document.querySelector('[aria-label="Journal body"]').textContent.includes(title), 'citation in the draft')
                return !document.querySelector('.ws-action-notice') && (await window.journal.invoke({type:'state'})).state.drafts.length === ${realDraftsBefore}
            })()`)
            Object.assign(
                result,
                await window.webContents.executeJavaScript(`(() => {
                const frame = document.querySelector('.ws-frame').getBoundingClientRect()
                const content = document.querySelector('#root').getBoundingClientRect()
                return {
                    fillsContentArea: Math.abs(frame.left - content.left) < 1 && Math.abs(frame.right - content.right) < 1 && Math.abs(frame.bottom - content.bottom) < 1,
                    cleanWritingSurface: !document.querySelector('.ws-writing-bar') && !document.querySelector('.ws-review-footer'),
                    fixtureHasNoPublishing: !document.querySelector('.ws-publish button'),
                    matchingPaneFooters: document.querySelector('.ws-writing-footer').getBoundingClientRect().height === document.querySelector('.ws-inspector-footer').getBoundingClientRect().height,
                    // The hidden smoke window pauses Motion; inspect the date mount while the visible preview verifies the trigger.
                    centeredDatePicker: Math.abs((document.querySelector('.ws-date').getBoundingClientRect().left + document.querySelector('.ws-date').getBoundingClientRect().right) / 2 - innerWidth / 2) < 1,
                    compactHeader: document.querySelector('.ws-topbar').getBoundingClientRect().height <= 60,
                    keyboardScrollablePanes: ['.ws-activity-scroll','.ws-paper-scroll','.ws-inspector-scroll'].every(selector => document.querySelector(selector+' [role="region"]')?.tabIndex === 0)
                }
            })()`)
            )
            await waitForSave(window)
            passed = Object.entries(result).every(([key, value]) =>
                key === 'node' ? value === 'undefined' : key === 'version' ? value === 1 : value === true
            )
            console.info(JSON.stringify({ ...result, electron: process.versions.electron, passed }))
        } catch (error) {
            console.error(error)
        }
        finishSmoke(passed)
    })
})
setTimeout(() => {
    console.error('Desktop workspace smoke test timed out')
    finishSmoke(false)
}, 30000).unref()
import(pathToFileURL(resolve('out/main/index.js')).href).catch(
    /** @param {unknown} error */ (error) => {
        console.error(error)
        finishSmoke(false)
    }
)
