import { gitConfiguration } from '../src/shared/activity-history'
import type { Activity } from '../src/shared/model'
import { run } from './effect-fixtures'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { commandSchema } from '../src/shared/model'
import { gitCheckout, workspace } from './fixtures'
import type { Repository } from '../src/shared/model'
import * as gitModule from '../src/main/git'
import { JournalDatabase } from '../src/main/journal-database'
import { join } from 'node:path'
it('manual refresh extends history using durable Git bodies and unchanged PR versions', async () => {
    const app = await workspace()
    const index = vi.spyOn(gitModule, 'indexCommits')
    try {
        app.remote.github = true
        await app.store.saveRepository({ ...app.repository, trackingStart: '2099-01-01' })
        await run(app.service.refresh())
        expect(await app.store.activities()).toEqual([])
        const key = `git:${app.repository.id}`
        const refs = (await app.store.acquisitionCheckpoint(key))?.refs
        expect(refs).toBeDefined()
        expect((await app.store.history(app.repository.id))?.items).toHaveLength(1)
        const start = app.remote.requests.length
        await run(app.service.refresh())
        const reads = app.remote.requests.slice(start).map((request) => request.url)
        expect(reads).toContainEqual(expect.stringContaining('/pulls?'))
        expect(reads.some((url) => /\/(commits|reviews|files|compare)(?:[/?]|$)/.test(url))).toBe(false)
        expect(index.mock.calls.at(-1)?.[1]).toEqual(refs)
        expect((await app.store.acquisitionCheckpoint(key))?.refs).toEqual(refs)

        const beforeHistory = app.remote.requests.length
        const reply = await run(app.service.handle(commandSchema.parse({ type: 'refresh', since: '2020-01-01' })))
        expect(reply.state.repositories[0].trackingStart).toBe('2020-01-01')
        expect(app.remote.requests.slice(beforeHistory).filter(({ url }) => url.includes('/pulls?'))).toHaveLength(1)
        expect(await app.store.activities()).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ kind: 'commit' }),
                expect.objectContaining({ kind: 'change-request' }),
                expect.objectContaining({ kind: 'review', date: expect.stringMatching(/^2026-10-07/) })
            ])
        )
        expect(index.mock.calls.at(-1)?.[1]).toEqual(refs)
        // Retained bodies are reprojected in SQLite, never transferred back through the Git interface.
        expect(reply.state.acquisition?.[`git:${app.repository.id}`].since).toBe('2020-01-01')
        const reopened = await JournalDatabase.open(join(app.directory, 'tracking.sqlite'))
        try {
            expect(reopened.config.repositories[0].trackingStart).toBe('2020-01-01')
            expect((await reopened.history(app.repository.id))?.items).toHaveLength(1)
        } finally {
            await reopened.close()
        }
    } finally {
        index.mockRestore()
        await app.close()
    }
})
it('extends only targeted active repositories and never moves an earlier history start forward', async () => {
    const app = await workspace()
    const other = await gitCheckout()
    const repository: Repository = {
        ...app.repository,
        remote: '',
        base: 'main',
        trackingStart: '2026-10-12',
        emails: [],
        available: true,
        removed: false,
        branchBases: {},
        branches: [],
        remotes: []
    }
    try {
        await app.store.saveRepository(repository)
        for (const fixtureRepository of [
            { ...repository, id: 'other', path: other.directory },
            { ...repository, id: 'removed', path: join(app.directory, 'removed'), removed: true }
        ])
            await app.store.saveRepository(fixtureRepository)
        await run(app.service.refresh({ source: 'git' }))
        const starts = () =>
            Object.fromEntries(app.store.config.repositories.map(({ id, trackingStart }) => [id, trackingStart]))
        expect(starts()[repository.id]).toBe('2026-10-12')
        await run(
            app.service.handle({
                type: 'refresh',
                repositoryId: repository.id,
                since: '2026-10-05',
                source: 'git'
            })
        )
        expect(starts()).toEqual({ [repository.id]: '2026-10-05', other: '2026-10-12', removed: '2026-10-12' })
        await run(app.service.handle({ type: 'refresh', since: '2026-10-08', source: 'git' }))
        expect(starts()).toEqual({ [repository.id]: '2026-10-05', other: '2026-10-08', removed: '2026-10-12' })
    } finally {
        await Promise.all([app.close(), other.close()])
    }
})

async function retainedHistory() {
    const app = await workspace()
    const repo: Repository = {
        id: app.repository.id,
        name: 'Projection',
        path: app.directory,
        remote: '',
        base: 'main',
        trackingStart: '2099-01-01',
        emails: app.repository.emails,
        branches: app.repository.branches,
        branchBases: {},
        remotes: [],
        removed: false,
        available: true
    }
    try {
        await app.store.saveRepository(repo)
        await run(app.service.refresh({ source: 'git' }))
        const checkpoint = await app.store.acquisitionCheckpoint('git:' + repo.id)
        const refs = checkpoint?.refs
        expect(refs).toBeDefined()
        const configuration = gitConfiguration(repo, {
            settings: app.store.config.settings,
            restoreId: app.store.generation
        })
        const items = Array.from({ length: 2001 }, (_, i): Activity => ({
            id: `commit-${String(i).padStart(5, '0')}`,
            repositoryId: repo.id,
            kind: 'commit',
            title: `Commit ${i}`,
            sha: String(i).padStart(40, '0'),
            author: 'me@example.com',
            date: '2026-10-06T00:00:00Z',
            description: '',
            files: [],
            branches: ['main'],
            deletedBranches: [],
            disposition: 'inbox',
            explicit: false
        }))
        await app.store.applyAcquisitionBatch({ repository: repo, historyDelta: { configuration, refs: refs!, items } })
        const key = `git:${repo.id}`
        await app.store.saveCheckpoint(key, {
            status: 'idle',
            since: '2099-01-01',
            historySince: '2099-01-01',
            historyTimezone: app.store.config.settings.timezone,
            configuration
        })
        return { app, repo, key, ids: items.map((item) => item.id) }
    } catch (error) {
        await app.close()
        throw error
    }
}
describe('retained Git history', () => {
    let history: Awaited<ReturnType<typeof retainedHistory>>
    // Persisting a full 2,000-commit page plus its overflow can exceed the default hook timeout on Windows CI.
    beforeAll(async () => {
        history = await retainedHistory()
    }, 30_000)
    afterAll(async () => {
        await history?.app.close()
    })
    it('reprojects cached history in durable bounded pages when the date range expands', async () => {
        const { app, repo, key, ids } = history
        await app.store.saveRepository({ ...repo, trackingStart: '2020-01-01' })
        await run(app.service.refresh({ source: 'git' }))
        const firstPage = (await app.store.activities(repo.id)).map((activity) => activity.id)
        expect(firstPage).toHaveLength(2000)
        const reopened = await JournalDatabase.open(join(app.directory, 'tracking.sqlite'))
        try {
            const progress = await reopened.acquisitionCheckpoint(key)
            expect(firstPage).toContain(progress?.historyProjection?.after)
            expect(progress?.historySince).toBe('2099-01-01')
            expect(progress?.windowEnd).toBeDefined()
        } finally {
            await reopened.close()
        }
        await run(app.service.refresh({ source: 'git' }))
        const imported = new Set((await app.store.activities(repo.id)).map((item) => item.id))
        expect(ids.filter((id) => !imported.has(id))).toEqual([])
        expect((await app.store.acquisitionCheckpoint(key))?.historyProjection).toBeUndefined()
        expect((await app.store.acquisitionCheckpoint(key))?.historySince).toBe('2020-01-01')
    })
})
