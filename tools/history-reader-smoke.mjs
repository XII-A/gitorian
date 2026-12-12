import { app } from 'electron'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tsImport } from 'tsx/esm/api'
import { strict as assert } from 'node:assert'
import { seedJournal } from './seed-journal.mjs'
import { finishSmoke } from './smoke-exit.mjs'
import { waitForRenderer } from './wait-for-renderer.mjs'

const profile = process.env.GITORIAN_SMOKE_PROFILE
app.setPath('userData', profile)
const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const entries = [
    {
        id: 'smoke-long',
        title: 'Long weekly entry',
        date: '2026-10-12',
        body: {
            type: 'doc',
            content: Array.from({ length: 40 }, (_, index) =>
                paragraph(
                    `Section ${index + 1}. This week I worked through the journal reader, checked its scrolling, and revisited earlier entries. The content should remain readable and return intact after choosing a different week.`
                )
            )
        }
    },
    {
        id: 'smoke-short',
        title: 'Short weekly entry',
        date: '2026-10-05',
        body: {
            type: 'doc',
            content: [paragraph('A short entry for checking that switching weeks updates the entire document.')]
        }
    }
].map((entry) => ({ ...entry, url: '', refreshedAt: `${entry.date}T12:00:00Z` }))

async function checkReader(window) {
    const contents = window.webContents
    const evaluate = (expression) => contents.executeJavaScript(expression)
    const until = (test, label) => evaluate(`(${waitForRenderer})(() => ${test}, ${JSON.stringify(label)})`)
    const click = async (selector) => {
        const find = `document.querySelector(${JSON.stringify(selector)})`
        await until(find, selector)
        await evaluate(find + '.click()')
    }
    const view = 'document.querySelector(\'.history-document [role="region"]\')'
    /** @param {number} index */
    const select = async (index) => {
        await click(`.history-month li:nth-child(${index + 1}) .history-row`)
        const { title, body } = entries[index]
        await until(
            `document.querySelector('.history-article h2')?.textContent === ${JSON.stringify(title)} &&
            document.querySelector('.history-article .tiptap')?.textContent.startsWith(${JSON.stringify(body.content[0].content[0].text)})`,
            title
        )
        const displayed = await evaluate(`document.querySelector('.history-article .tiptap').textContent`)
        assert.equal(
            displayed,
            body.content.map((node) => node.content[0].text).join(''),
            'The displayed entry body did not follow the selection'
        )
        assert.equal(await evaluate(view + '.scrollTop'), 0, 'Selected entry did not reset reader scroll')
    }
    await click('.history-trigger')
    await select(0)
    await until(`${view}.scrollHeight > ${view}.clientHeight * 2`, 'a scrollable long entry')
    await evaluate(`window.__readerSmokeNode = document.querySelector('.history-entry-dialog'); true`)
    contents.debugger.attach('1.3')
    const wheel = async () => {
        await until(
            `(() => {
            const viewport = ${view}
            const rect = viewport.getBoundingClientRect()
            return viewport.contains(document.elementFromPoint(rect.x+rect.width/2, rect.y+rect.height/2))
        })()`,
            'the reader to be under the pointer'
        )
        const point = await evaluate(`(() => {
            const rect=${view}.getBoundingClientRect()
            return {x:rect.x+rect.width/2, y:rect.y+rect.height/2}
        })()`)
        await contents.debugger.sendCommand('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
        await contents.debugger.sendCommand('Input.dispatchMouseEvent', {
            type: 'mouseWheel',
            ...point,
            deltaX: 0,
            deltaY: 600
        })
        await until(view + '.scrollTop > 0', 'real wheel scrolling in the reader')
    }
    await wheel()
    for (let i = 0; i < 3; i++) {
        await select(1)
        await select(0)
        assert(
            await evaluate(`document.querySelector('.history-entry-dialog')===window.__readerSmokeNode`),
            'Entry switching remounted the dialog'
        )
    }
    await wheel()
    await click('.entry-history [aria-label="Close drawer"]')
    await until(
        `!document.querySelector('.history-entry-dialog') && getComputedStyle(document.body).pointerEvents!=='none'`,
        'closing the reader and releasing the body lock'
    )
    console.info(
        JSON.stringify({
            realWheelScroll: true,
            longShortLongBodyRestored: true,
            repeatedSelections: 3,
            dialogRetained: true,
            cleanup: true,
            passed: true
        })
    )
}

function fail(error) {
    console.error(error)
    finishSmoke(false)
}
async function run() {
    const { initialState } = await tsImport('../src/shared/model.ts', import.meta.url)
    const state = initialState()
    state.settings.refreshMinutes = 0
    await seedJournal(profile, { ...state, entries })
    app.once('browser-window-created', (_, window) => {
        window.show = () => window.showInactive()
        window.webContents.setBackgroundThrottling(false)
        window.webContents.once('did-finish-load', () => {
            void checkReader(window).then(() => finishSmoke(true), fail)
        })
    })
    await import(pathToFileURL(resolve('out/main/index.js')).href)
}
setTimeout(() => fail(new Error('History reader smoke timed out')), 30000).unref()
await run().catch(fail)
