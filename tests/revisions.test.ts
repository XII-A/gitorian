import { fingerprint } from '../src/main/git'
import { backupState } from './database-fixtures'
import { run } from './effect-fixtures'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { coveredEntries, inbox } from '../src/shared/model'
import { journal, patch, remoteWorkspace, workspace } from './fixtures'
import { weekOf } from '../src/shared/model'
// Keep the live refresh timestamps and historical remote fixtures in the same week.
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())
async function githubWorkspace(create: () => ReturnType<typeof remoteWorkspace> = remoteWorkspace) {
    const app = await create()
    app.remote.github = true
    // Model a provider round trip on the same clock as the refresh and quota windows.
    app.remote.beforeRequest = () => {
        vi.setSystemTime(Date.now() + 200)
        return Promise.resolve()
    }
    // Separate refreshes so they do not form an instantaneous quota burst.
    const refresh = async () => {
        vi.setSystemTime(Date.now() + 30_000)
        await run(app.service.refresh({ source: 'remote' }))
    }
    return { ...app, refresh }
}
it('pins a selected PR revision and leaves later changes uncovered', async () => {
    const app = await githubWorkspace()
    try {
        await app.store.saveRepository({
            ...app.repository,
            emails: [...app.repository.emails, 'second@example.com'],
            trackingStart: '2026-10-05'
        })
        await app.refresh()
        const [pr] = await app.store.activities(app.repository.id, 'change-request')
        expect((await app.store.activity(pr.id))!.base).toBe('main')
        expect((await app.store.activities()).some((item) => item.kind === 'review' && item.author === 'me')).toBe(true)
        expect(
            (await app.store.activities()).some(
                (item) => item.kind === 'commit' && item.author === 'second@example.com'
            )
        ).toBe(true)
        const draft = await app.store.createDraft('2026-10-05')
        await run(app.service.handle({ type: 'select', draftId: draft.id, activityId: pr.id, included: true }))
        const selectedRevision = (await app.store.draft(draft.id))!.selections[0].revision
        app.remote.patch = patch.replace('+new', '+later')
        app.remote.head = 'e'.repeat(40)
        await app.refresh()
        expect((await app.store.activity(pr.id))!.revision).not.toBe(selectedRevision)
        await run(app.service.handle({ type: 'publish', draftId: draft.id }))
        const published = await app.store.readWorkspace()
        expect(published.coverage[0].revision).toBe(selectedRevision)
        expect(coveredEntries(published, (await app.store.activity(pr.id))!)).toEqual([])
        expect(inbox(published, '2026-10-05').filter((item) => item.kind === 'change-request')).toHaveLength(1)
    } finally {
        await app.close()
    }
})
it('retains published coverage after an equivalent PR rewrite', async () => {
    const app = await githubWorkspace()
    try {
        await app.store.saveRepository({
            ...app.repository,
            emails: [...app.repository.emails, 'second@example.com'],
            trackingStart: '2026-10-05'
        })
        await run(app.service.handle({ type: 'refresh', source: 'remote' }))
        const [pr] = await app.store.activities(app.repository.id, 'change-request')
        const draft = await app.store.createDraft('2026-10-05')
        await run(app.service.handle({ type: 'select', draftId: draft.id, activityId: pr.id, included: true }))
        const selectedRevision = (await app.store.draft(draft.id))!.selections[0].revision
        await run(app.service.handle({ type: 'publish', draftId: draft.id }))
        app.remote.patch = patch.replace('1111111..2222222', '9999999..aaaaaaa').replace('@@ -1 +1 @@', '@@ -9 +9 @@')
        app.remote.head = 'f'.repeat(40)
        await app.refresh()
        expect((await app.store.activity(pr.id))!.revision).toBe(selectedRevision)
        expect(coveredEntries(await app.store.readWorkspace(), (await app.store.activity(pr.id))!)).toHaveLength(1)
        expect(fingerprint(patch.replace('+new', '+ new'))).not.toBe(fingerprint(patch))
    } finally {
        await app.close()
    }
})
it('does not infer whole-PR coverage from commits and suppresses a known integration duplicate', async () => {
    const app = await githubWorkspace()
    try {
        app.remote.merged = true
        {
            app.repository.emails.push('second@example.com')
            await app.store.saveRepository(app.repository)
        }
        // These are separate refreshes, not an instantaneous quota burst.
        vi.setSystemTime(new Date(Date.now() + 30000))
        await run(app.service.handle({ type: 'refresh' }))
        const [pr] = await app.store.activities(app.repository.id, 'change-request')
        const commit = (await app.store.activities()).find((item) => item.sha === 'd'.repeat(40))!
        const draft = await app.store.createDraft('2026-10-05')
        await run(
            app.service.handle({
                type: 'select',
                draftId: draft.id,
                activityId: commit.id,
                included: true
            })
        )
        await run(app.service.handle({ type: 'publish', draftId: draft.id }))
        expect(coveredEntries(await app.store.readWorkspace(), (await app.store.activity(pr.id))!)).toEqual([])
        await app.store.applyAcquisitionBatch({
            activities: [
                {
                    ...commit,
                    id: 'integration',
                    sha: 'c'.repeat(40),
                    date: '2026-10-07T10:00:00Z'
                }
            ]
        })
        const items = inbox(await backupState(app.store), '2026-10-05')
        expect(items.some((item) => item.id === 'integration')).toBe(false)
        expect(items.some((item) => item.kind === 'merged')).toBe(true)
    } finally {
        await app.close()
    }
})
it('resumes a verified partial Notion save without creating a second page and maps the selected week', async () => {
    const app = await journal()
    try {
        await app.store.setDestination({
            kind: 'database',
            id: 'source',
            titleProperty: 'Reflection',
            dateProperty: 'Week'
        })
        const draft = await app.store.createDraft('2026-09-07')
        {
            draft.body = {
                type: 'doc',
                content: Array.from({ length: 120 }, (_, index) => ({
                    type: 'paragraph',
                    content: [{ type: 'text', text: `Reflection ${index}` }]
                }))
            }
            await app.store.saveDraft(draft, draft.version)
        }
        app.remote.failAppend = true
        await expect(run(app.service.handle({ type: 'publish', draftId: draft.id }))).rejects.toThrow(
            'Append connection lost'
        )
        expect((await app.store.publications())[0].status).toBe('unknown')
        expect((await backupState(app.store)).coverage).toEqual([])
        await run(app.service.handle({ type: 'reconcile', saveId: (await app.store.publications())[0].id }))
        expect(app.remote.pages).toHaveLength(1)
        expect(app.remote.pages[0].blocks).toHaveLength(120)
        const creation = app.remote.requests.find(
            (request) => request.method === 'POST' && request.url.endsWith('/pages')
        )!
        expect(creation.body?.parent).toEqual({ data_source_id: 'source' })
        expect(creation.body?.properties).toHaveProperty('Week.date.start', '2026-09-07')
        expect((await app.store.publications())[0].status).toBe('confirmed')
    } finally {
        await app.close()
    }
})
it('loads and caches remote authored commit diffs when the object is absent locally', async () => {
    const app = await githubWorkspace(workspace)
    try {
        {
            app.repository.emails.push('second@example.com')
            await app.store.saveRepository(app.repository)
        }
        // These are separate refreshes, not an instantaneous quota burst.
        vi.setSystemTime(new Date(Date.now() + 30000))
        await run(app.service.handle({ type: 'refresh' }))
        const commit = (await app.store.activities()).find((item) => item.sha === 'd'.repeat(40))!
        const reply = await run(app.service.handle({ type: 'details', activityId: commit.id }))
        expect(reply.diff).toContain('+new')
        expect((await app.store.activity(commit.id))?.files).toEqual([{ name: 'a.ts', status: 'modified' }])
        app.remote.github = false
        expect((await run(app.service.handle({ type: 'details', activityId: commit.id }))).diff).toContain('+new')
    } finally {
        await app.close()
    }
})
it('does not import newly discovered old PR work as fresh but detects later net changes with old author dates', async () => {
    const app = await githubWorkspace()
    try {
        app.remote.authorDate = '2025-01-01T12:00:00Z'
        const refresh = async () => {
            await app.refresh()
            return backupState(app.store)
        }
        const initial = await refresh()
        const week = weekOf(new Date(), initial.settings)
        const pr = initial.activities.find((item) => item.kind === 'change-request')!
        expect(inbox(initial, week).some((item) => item.id === pr.id)).toBe(false)
        expect(initial.diffs[pr.id]).toBeUndefined()
        app.remote.head = 'e'.repeat(40)
        app.remote.patch = patch.replace('1111111..2222222', '3333333..4444444')
        expect(inbox(await refresh(), week).some((item) => item.id === pr.id)).toBe(false)
        app.remote.patch = patch.replace('+new', '+new work')
        expect(inbox(await refresh(), week).filter((item) => item.id === pr.id)).toHaveLength(1)
    } finally {
        await app.close()
    }
})
it('keeps edits made after an uncertain save editable when the earlier captured entry is reconciled', async () => {
    const app = await journal()
    try {
        const draft = await app.store.createDraft('2026-10-05')
        app.remote.loseCreateResponse = true
        await expect(run(app.service.handle({ type: 'publish', draftId: draft.id }))).rejects.toThrow()
        await run(app.service.handle({ type: 'draft', draft: { ...draft, title: 'Further reflection' } }))
        await run(app.service.handle({ type: 'reconcile', saveId: (await app.store.publications())[0].id }))
        const reconciled = await app.store.readWorkspace()
        expect(reconciled.drafts[0]).toMatchObject({
            title: 'Further reflection',
            publishedEntryId: reconciled.entries[0].id
        })
        expect(reconciled.entries[0].title).not.toBe('Further reflection')
        await run(
            app.service.handle({
                type: 'draft',
                draft: { ...(await app.store.draft(draft.id))!, title: 'Further reflection, edited again' }
            })
        )
        await run(app.service.handle({ type: 'publish', draftId: draft.id }))
        expect(app.remote.pages).toHaveLength(1)
        expect((await app.store.readWorkspace()).entries[0].title).toBe('Further reflection, edited again')
    } finally {
        await app.close()
    }
})
it('conservatively surfaces changed references for old PRs whose patches cannot be compared', async () => {
    const app = await githubWorkspace()
    try {
        app.remote.authorDate = '2025-01-01T12:00:00Z'
        app.remote.patch = 'Binary files a/image.png and b/image.png differ'
        const refresh = async () => {
            await app.refresh()
            return backupState(app.store)
        }
        const initial = await refresh()
        const week = weekOf(new Date(), initial.settings)
        const pr = initial.activities.find((item) => item.kind === 'change-request')!
        expect(inbox(initial, week).some((item) => item.id === pr.id)).toBe(false)
        expect(inbox(await refresh(), week).some((item) => item.id === pr.id)).toBe(false)
        app.remote.head = 'f'.repeat(40)
        const changed = await refresh()
        expect(inbox(changed, week).some((item) => item.id === pr.id)).toBe(true)
        expect(coveredEntries(changed, (await app.store.activity(pr.id))!)).toEqual([])
    } finally {
        await app.close()
    }
})
it('identifies an old cached patch after a failed refresh rather than presenting it as the new revision', async () => {
    const app = await githubWorkspace()
    try {
        await app.refresh()
        const [pr] = await app.store.activities(app.repository.id, 'change-request')
        await run(app.service.handle({ type: 'details', activityId: pr.id }))
        const cachedRevision = (await app.store.activity(pr.id))!.diffRevision
        app.remote.head = 'f'.repeat(40)
        app.remote.failDiff = true
        await app.refresh()
        expect((await app.store.activity(pr.id))!.revision).toBeUndefined()
        expect((await app.store.activity(pr.id))!.diffRevision).toBe(cachedRevision)
        expect(await app.store.patch(pr.id)).toContain('+new')
        await expect(run(app.service.handle({ type: 'details', activityId: pr.id }))).rejects.toThrow('unavailable')
        expect(coveredEntries(await app.store.readWorkspace(), (await app.store.activity(pr.id))!)).toEqual([])
    } finally {
        await app.close()
    }
})
it.each([
    {
        merge: 'two-parent merge',
        parents: ['b'.repeat(40), 'a'.repeat(40)],
        finalPatch: patch.replace('+new', '+resolved during integration'),
        expectedPatch: patch.replace('+new', '+resolved during integration')
    },
    {
        merge: 'linear merge with an unproven range',
        parents: ['b'.repeat(40)],
        finalPatch: patch.replace('+new', '+last rebased commit only'),
        expectedPatch: patch
    }
])('distinguishes the published revision from a $merge', async ({ parents, finalPatch, expectedPatch }) => {
    const app = await githubWorkspace()
    try {
        await app.refresh()
        const [pr] = await app.store.activities(app.repository.id, 'change-request')
        const draft = await app.store.createDraft('2026-10-05')
        await run(app.service.handle({ type: 'select', draftId: draft.id, activityId: pr.id, included: true }))
        await run(app.service.handle({ type: 'publish', draftId: draft.id }))
        app.remote.merged = true
        app.remote.mergeParents = parents
        app.remote.finalPatch = finalPatch
        await app.refresh()
        if (parents.length === 1) await run(app.service.handle({ type: 'details', activityId: pr.id }))
        const merged = (await app.store.activity(pr.id))!
        expect(merged.head).toBe('c'.repeat(40))
        expect(await app.store.patch(pr.id)).toBe(expectedPatch)
        if (parents.length === 1) expect(merged.fingerprint).toBeUndefined()
        expect(coveredEntries(await app.store.readWorkspace(), merged)).toEqual([])
        expect(await app.store.activities(app.repository.id, 'merged')).toHaveLength(1)
    } finally {
        await app.close()
    }
})
