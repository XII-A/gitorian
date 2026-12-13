import { Effect } from 'effect'
import { JournalError } from '../src/main/journal-context'
import { run } from './effect-fixtures'
import { expect, it } from 'vitest'
import { mkdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { journal } from './fixtures'
import { stateSchema, initialState, type Repository, type RepositoryImportProgress } from '../src/shared/model'
import { repositoryPatch, settingsChanges } from '../src/renderer/settings-model'

import { importNotice } from '../src/renderer/background-work'

it('keeps import notifications brief and private and reports partial results once work has finished', () => {
    const job = { completed: 3, total: 3, message: 'C:\\private\\broken: not a Git repository' }
    expect(importNotice({ ...job, status: 'running' })).toBeUndefined()
    expect(importNotice({ ...job, status: 'error' })).toEqual({
        type: 'error',
        title: 'Import failed',
        description: 'Check folder access and try again.'
    })
    expect(importNotice({ ...job, status: 'cancelled' })?.title).toBe('Import stopped')
    expect(importNotice({ ...job, status: 'done', skipped: 1 })).toEqual({
        type: 'warning',
        title: '1 folder skipped',
        description: 'Check the folder and try again.'
    })
    expect(importNotice({ ...job, status: 'done', skipped: 2 })?.title).toBe('2 folders skipped')
    expect(importNotice({ ...job, status: 'done' })).toEqual({ type: 'success', title: 'Import complete' })
})

it('keeps successful imports quiet on the repository list and only suppresses recoverable warnings there', () => {
    const job = { status: 'done' as const, completed: 3, total: 3 }
    const partial = { ...job, skipped: 1, skippedItems: [{ path: 'private/folder', reason: 'unreadable' }] }
    expect(importNotice(job, true)).toBeUndefined()
    expect(importNotice(partial, true)).toBeUndefined()
    expect(importNotice(partial, false)?.title).toBe('1 folder skipped')
    expect(importNotice({ ...job, skipped: 1 }, true)?.type).toBe('warning')
    expect(importNotice({ ...job, status: 'error' }, true)?.type).toBe('error')
    expect(importNotice({ ...job, status: 'cancelled' }, true)?.title).toBe('Import stopped')
})

it('warns for unsaved preferences, template and repository edits while destination changes apply independently', () => {
    const saved = initialState()
    const repository: Repository = {
        id: 'repo',
        name: 'Project',
        path: 'project',
        remote: '',
        base: 'main',
        trackingStart: '2026-10-05',
        emails: ['me@example.com'],
        available: true,
        removed: false,
        branchBases: {},
        branches: ['main']
    }
    saved.repositories = [repository]
    const dirty = (settings = saved.settings, repos = saved.repositories) =>
        settingsChanges(settings, repos, saved).dirty
    expect(dirty()).toBe(false)
    for (const patch of [
        { timezone: 'UTC' === saved.settings.timezone ? 'Europe/Istanbul' : 'UTC' },
        { refreshMinutes: saved.settings.refreshMinutes + 1 },
        { weekStart: (saved.settings.weekStart + 1) % 7 },
        {
            template: {
                type: 'doc',
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'New template' }] }]
            }
        }
    ])
        expect(dirty({ ...saved.settings, ...patch })).toBe(true)
    expect(
        dirty({
            ...saved.settings,
            destination: { kind: 'page', id: 'confirmed-page', titleProperty: 'Name', dateProperty: '' }
        })
    ).toBe(false)
    for (const patch of [
        { base: 'develop' },
        { remote: 'https://github.com/example/project' },
        { trackingStart: '2026-10-06' },
        { emails: ['other@example.com'] },
        { removed: true }
    ])
        expect(dirty(saved.settings, [{ ...repository, ...patch }])).toBe(true)
    expect(dirty()).toBe(false)
    // After a folder is located, fresh tracking and author data should flow through a staged base edit.
    const original = { ...repository, available: false, removed: true }
    const patch = repositoryPatch(original, { ...original, base: 'develop' })
    const located = { ...repository, path: 'new', emails: ['local@example.com'], removed: false }
    expect({ ...located, ...patch }).toEqual({ ...located, base: 'develop' })
    expect(repositoryPatch(located, { ...located, emails: [...located.emails] })).toEqual({})
    const other = { ...repository, id: 'other' }
    saved.repositories.push(other)
    const stopped = { ...repository, removed: true }
    const changes = settingsChanges(
        { ...saved.settings, refreshMinutes: 0 },
        [{ ...other, path: 'moved', available: false, branches: ['new'] }, stopped],
        saved
    )
    expect(changes).toEqual({ dirty: true, preferences: true, template: false, repositories: [stopped] })
})
it('compares against the latest saved settings and ignores refreshed metadata and object key order', () => {
    const saved = initialState()
    const template = { type: 'doc', content: [{ type: 'heading', attrs: { level: 2, id: 'heading' } }] }
    saved.settings.template = template
    const local = { ...saved.settings, refreshMinutes: saved.settings.refreshMinutes + 1 }
    expect(settingsChanges(local, [], saved).dirty).toBe(true)
    saved.settings = { ...local, layout: { ...local.layout, hidden: ['details'] } }
    expect(settingsChanges(local, [], saved).dirty).toBe(false)
    expect(
        settingsChanges(
            { ...local, template: { content: [{ attrs: { id: 'heading', level: 2 }, type: 'heading' }], type: 'doc' } },
            [],
            saved
        ).dirty
    ).toBe(false)
})
const execute = promisify(execFile)
it('imports only selected working trees from a current scan and resumes stopped tracking', async () => {
    const app = await journal()
    const parent = join(app.directory, 'projects')
    try {
        const one = join(parent, 'one')
        for (const path of [one, join(parent, 'team', 'two'), join(parent, 'unchecked')])
            await execute('git', ['init', '--template=', '-b', 'main', path], { windowsHide: true })
        for (const path of [join(one, 'nested'), join(parent, 'node_modules', 'ignored'), join(parent, 'broken')])
            await mkdir(join(path, '.git'), { recursive: true })
        const abandoned = (await run(app.service.scanRepositories(parent))).repositoryScan!
        const progress: RepositoryImportProgress[] = []
        const scan = (await run(app.service.scanRepositories(parent, (update) => progress.push(update))))
            .repositoryScan!
        expect(scan.repositories.map((item) => item.name).sort()).toEqual(['broken', 'one', 'two', 'unchecked'])
        const selected = scan.repositories.filter((item) => item.name !== 'unchecked').map((item) => item.path)
        await expect(run(app.service.importRepositories(abandoned.id, selected))).rejects.toThrow('expired')
        await expect(run(app.service.importRepositories(scan.id, [app.directory]))).rejects.toThrow('scanned folder')
        await expect(run(app.service.importRepositories(scan.id, []))).rejects.toThrow('Select repositories')
        expect(app.store.config.repositories).toEqual([])
        expect(app.store.config.repositoryImport).toBeUndefined()
        const first = await run(
            app.service.importRepositories(scan.id, [...selected, selected[0]], (update) => {
                progress.push(update)
                if (update.stage === 'settled')
                    expect(app.store.config.repositoryImport).toMatchObject({
                        id: update.id,
                        status: 'done',
                        skipped: 1
                    })
            })
        )
        expect(progress.at(-1)).toEqual({ stage: 'settled', id: first.state.repositoryImport?.id })
        expect(progress[0]).toEqual({ stage: 'discovering', scanned: 0, found: 0 })
        const discovery = progress.filter((update) => update.stage === 'discovering')
        expect(discovery.at(-1)?.found).toBe(4)
        expect(discovery.map((update) => update.scanned)).toEqual([...discovery.keys()])
        expect(progress.filter((update) => update.stage === 'processing')).toEqual([
            { stage: 'processing', completed: 0, total: 3 },
            { stage: 'processing', completed: 1, total: 3 },
            { stage: 'processing', completed: 2, total: 3 },
            { stage: 'processing', completed: 3, total: 3 }
        ])
        expect(first.message).toContain('Added 2 repositories.')
        expect(first.message).toContain('Skipped 1 unreadable or invalid folder.')
        expect(first.state.repositories.map((repo) => repo.name).sort()).toEqual(['one', 'two'])
        expect(app.store.config.repositoryImport?.total).toBe(3)
        await expect(run(app.service.importRepositories(scan.id, selected))).rejects.toThrow('expired')
        const tracked = app.store.config.repositories.find((repo) => repo.name === 'one')!
        expect(tracked.path).toBe(await realpath(one))
        await app.store.saveRepository({ ...tracked, removed: true })
        const rescan = (await run(app.service.scanRepositories(parent))).repositoryScan!
        expect(rescan.repositories.find((item) => item.name === 'one')?.status).toBe('stopped')
        expect(rescan.repositories.find((item) => item.name === 'two')?.status).toBe('tracked')
        const again = await run(app.service.importRepositories(rescan.id, selected))
        expect(again.message).toContain('Added 0 repositories.')
        expect(again.message).toContain('Resumed tracking for 1 repository.')
        expect(again.state.repositories).toHaveLength(2)
        expect(again.state.repositories.find((repo) => repo.id === tracked.id)?.removed).toBe(false)
        const subfolder = join(one, 'src')
        await mkdir(subfolder)
        await expect(run(app.service.addRepository(subfolder))).rejects.toThrow('already tracked')
    } finally {
        await app.close()
    }
})
it('uses a saved Arc template for new drafts without changing existing writing', async () => {
    const app = await journal()
    try {
        await run(app.service.handle({ type: 'newDraft', week: '2026-10-05' }))
        const original = (await app.store.draftForWeek('2026-10-05'))!.body
        const template = {
            type: 'doc',
            content: [
                { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'What changed' }] },
                { type: 'paragraph', content: [{ type: 'text', text: 'Keep one lesson.', marks: [{ type: 'bold' }] }] }
            ]
        }
        const openSettings = structuredClone(app.store.config.settings)
        await app.store.setDestination({
            kind: 'page',
            id: 'newly-confirmed-page',
            titleProperty: 'Name',
            dateProperty: ''
        })
        await run(app.service.handle({ type: 'settings', settings: { ...openSettings, template } }))
        expect(app.store.config.settings.destination?.id).toBe('newly-confirmed-page')
        await run(app.service.handle({ type: 'newDraft', week: '2026-10-12' }))
        const next = (await app.store.draftForWeek('2026-10-12'))!
        expect(next.body).toEqual(template)
        expect((await app.store.draftForWeek('2026-10-05'))!.body).toEqual(original)
        next.body.content![0].content![0].text = 'Edited independently'
        await app.store.saveDraft(next, next.version)
        expect(app.store.config.settings.template).toEqual(template)
    } finally {
        await app.close()
    }
})
it('discards obsolete OAuth app settings from old journals without losing account or writing', () => {
    const saved = initialState()
    const restored = stateSchema.parse({ ...saved, settings: { ...saved.settings, githubClientId: 'old-user-app' } })
    expect(restored.settings).not.toHaveProperty('githubClientId')
    expect(restored.settings.template).toEqual(saved.settings.template)
})
it('reports invalid timezone settings through the recoverable journal failure channel', async () => {
    const app = await journal()
    try {
        const before = structuredClone(app.store.config.settings)
        const result = await run(
            app.service
                .handle({ type: 'settings', settings: { ...before, timezone: 'Invalid/Zone' } })
                .pipe(Effect.catchAll((error) => Effect.succeed({ failure: error instanceof JournalError })))
        )
        expect(result).toEqual({ failure: true })
        expect(app.store.config.settings).toEqual(before)
    } finally {
        await app.close()
    }
})
