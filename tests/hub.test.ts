import { describe, expect, it } from 'vitest'
import { initialState } from '../src/shared/model'
import { gitConfiguration } from '../src/shared/activity-history'
import { emptyWeekStatus } from '../src/renderer/use-week-history'
import type { Activity } from '../src/shared/model'
import { journalWeek, offsetDay, weekEntryAction, draftExcerpt } from '../src/renderer/hub-model'
import { projectActivityRange, rangeActivities } from '../src/renderer/activity-projection'
import { shortcutLabels } from '../src/renderer/journal-shortcuts'
import { sampleState } from './workspace-fixture'

it.each([
    ['Win32', 'Ctrl'],
    ['Linux x86_64', 'Ctrl'],
    ['MacIntel', '⌘']
])('labels desktop shortcuts for %s', (platform, modifier) => {
    expect(shortcutLabels(platform)).toMatchObject({
        settings: modifier + '+,',
        focus: modifier + '+\\',
        previous: 'Alt+←',
        next: 'Alt+→',
        refresh: 'F5'
    })
})

it('only confirms a quiet week after the selected page and all tracked sources are covered', () => {
    const week = '2026-10-05'
    const state = initialState()
    expect(emptyWeekStatus(state, week)).toBe('unconnected')
    const [repo, removed] = sampleState(week).repositories
    state.repositories = [repo, { ...removed, removed: true }]
    const git = {
        status: 'idle' as const,
        configuration: gitConfiguration(repo, state),
        historySince: week,
        historyTimezone: state.settings.timezone
    }
    state.acquisition = { ['git:' + repo.id]: git }
    expect(emptyWeekStatus(state, week)).toBe('loading')
    state.activityPage = { since: week, until: '2026-10-11', next: { id: 'more', instant: 1 } }
    expect(emptyWeekStatus(state, week)).toBe('loading')
    state.activityPage.next = undefined
    expect(emptyWeekStatus(state, week)).toBe('quiet')
    state.acquisition['git:' + repo.id] = { ...git, status: 'error', error: 'git failed' }
    expect(emptyWeekStatus(state, week)).toBe('incomplete')
    state.acquisition['git:' + repo.id] = { ...git, status: 'running' }
    expect(emptyWeekStatus(state, week)).toBe('loading')
    state.acquisition['git:' + repo.id] = git
    repo.accountId = 'new-account'
    expect(emptyWeekStatus(state, week)).not.toBe('quiet')
})

it('previews the writing without repeating template prompts or splitting emoji', () => {
    const state = sampleState('2026-10-05')
    const draft = state.drafts[0]
    state.settings.template = { type: 'doc', content: [draft.body.content![0]] }
    draft.body.content = [
        ...state.settings.template.content!,
        { type: 'paragraph', content: [{ type: 'text', text: '📝'.repeat(90) }] }
    ]
    expect(draftExcerpt(draft, state.settings.template)).toBe('📝'.repeat(78) + '…')
    draft.body = state.settings.template
    expect(draftExcerpt(draft, state.settings.template)).toBe(draft.title)
})

it('opens the writing or publication belonging to the viewed week', () => {
    const week = '2026-10-05'
    const state = sampleState(week)
    const draft = state.drafts[0]
    expect(weekEntryAction(state, week, week).label).toBe('Continue this week’s entry')
    expect(weekEntryAction(state, '2026-09-28', week)).toEqual({ label: 'Open entry', readerId: 'notion:sample-entry' })
    draft.publishedEntryId = 'published'
    expect(weekEntryAction(state, week, week).label).toBe('Open this week’s entry')
    state.drafts = [
        { ...draft, publishedEntryId: undefined, title: '2026-10-05 – 2026-10-11', body: state.settings.template }
    ]
    state.entries = []
    expect(weekEntryAction(state, week, week).label).toBe('Write this week’s entry')
    state.activityPage = { since: week, until: '2026-10-11', publishedEntryId: 'imported' }
    expect(weekEntryAction(state, week, '2026-10-12')).toEqual({ label: 'Open entry', readerId: 'notion:imported' })
})

describe('weekly hub calendar ranges', () => {
    it('includes both endpoints in the journal timezone, even across the DST transition', () => {
        const state = initialState()
        state.settings.timezone = 'America/New_York'
        state.repositories.push({
            id: 'repo',
            name: 'journal',
            path: '',
            remote: '',
            base: 'main',
            trackingStart: '2026-01-01',
            emails: [],
            available: true,
            removed: false,
            branches: [],
            branchBases: {}
        })
        const activity = (id: string, date: string): Activity => ({
            id,
            date,
            repositoryId: 'repo',
            kind: 'commit',
            title: id,
            author: '',
            branches: [],
            description: '',
            files: [],
            disposition: 'inbox',
            explicit: false,
            deletedBranches: []
        })
        state.activities = [
            activity('before', '2026-03-08T04:59:59Z'),
            activity('start', '2026-03-08T05:00:00Z'),
            activity('end', '2026-03-09T03:59:59Z'),
            activity('after', '2026-03-09T04:00:00Z')
        ]
        expect(rangeActivities(state, '2026-03-08', '2026-03-08').map((item) => item.id)).toEqual(['end', 'start'])
        // Legacy tracking decisions must not change the selected date range.
        state.activities[1].disposition = 'dismissed'
        state.activities[2].disposition = 'deferred'
        state.activities[2].deferUntil = '2026-04-01'
        state.entries.push({
            id: 'saved-entry',
            title: 'Earlier reflection',
            date: '2026-03-08',
            url: 'https://notion.so/saved-entry',
            body: { type: 'doc', content: [] },
            refreshedAt: '2026-03-09T04:00:00Z'
        })
        state.coverage.push({ activityId: 'end', entryId: 'saved-entry' })
        state.repositories[0].trackingStart = '2026-04-01'
        state.activities[0].explicit = true
        expect(rangeActivities(state, '2026-03-08', '2026-03-08').map((item) => item.id)).toEqual(['end', 'start'])
        state.repositories[0].removed = true
        expect(rangeActivities(state, '2026-03-08', '2026-03-08')).toEqual([])
    })
    it('uses the selected calendar date and configured week start without shifting timezones twice', () => {
        expect(journalWeek('2026-10-07', 1)).toBe('2026-10-05')
        expect(journalWeek('2026-10-04', 1)).toBe('2026-09-28')
        expect(journalWeek('2026-10-04', 0)).toBe('2026-10-04')
        expect(offsetDay('2026-03-08', 1)).toBe('2026-03-09')
        expect(offsetDay('2026-12-31', 1)).toBe('2027-01-01')
    })
})

describe('weekly hub pull request grouping', () => {
    const stateWithPull = () => {
        const state = sampleState('2026-10-05')
        state.settings.timezone = 'UTC'
        const pull: Activity = {
            ...state.activities[8],
            id: 'repo:pr:42',
            changeRequestId: 'repo:pr:42',
            kind: 'change-request',
            title: '#42 Keep uploads safe',
            date: '2026-10-07T10:00:00Z',
            changeRequest: {
                status: 'merged',
                openedAt: '2026-09-30T10:00:00Z',
                commitDates: ['2026-10-02T10:00:00Z', '2026-10-07T10:00:00Z'],
                closedAt: '2026-10-14T10:00:00Z',
                mergedAt: '2026-10-14T10:00:00Z'
            }
        }
        state.activities = [
            pull,
            {
                ...pull,
                changeRequest: undefined,
                id: `${pull.id}:opened`,
                kind: 'opened',
                date: pull.changeRequest!.openedAt
            },
            {
                ...pull,
                changeRequest: undefined,
                id: `${pull.id}:merged`,
                kind: 'merged',
                date: pull.changeRequest!.mergedAt!
            }
        ]
        return { state, pull }
    }

    it('shows one canonical PR per active week at that week’s latest event, preserving current status', () => {
        const { state, pull } = stateWithPull()
        const snapshot = structuredClone(state.activities)
        for (const [start, end, date] of [
            ['2026-09-28', '2026-10-04', '2026-10-02T10:00:00Z'],
            ['2026-10-05', '2026-10-11', '2026-10-07T10:00:00Z'],
            ['2026-10-12', '2026-10-18', '2026-10-14T10:00:00Z']
        ]) {
            const rows = rangeActivities(state, start, end)
            expect(rows).toHaveLength(1)
            expect(rows[0]).toMatchObject({ id: pull.id, kind: 'change-request', title: pull.title, date })
            expect(rows[0].changeRequest?.status).toBe('merged')
        }
        expect(rangeActivities(state, '2026-10-19', '2026-10-25')).toEqual([])
        expect(state.activities).toEqual(snapshot)
    })

    it('collapses same-week milestones while keeping commits, reviews and other repositories distinct', () => {
        const { state, pull } = stateWithPull()
        pull.changeRequest!.openedAt = '2026-10-05T10:00:00Z'
        pull.changeRequest!.mergedAt = '2026-10-09T10:00:00Z'
        pull.changeRequest!.closedAt = pull.changeRequest!.mergedAt
        state.activities[1].date = pull.changeRequest!.openedAt
        state.activities[2].date = pull.changeRequest!.mergedAt
        state.activities.push(
            { ...pull, id: 'commit', kind: 'commit' },
            { ...pull, id: 'review', kind: 'review' },
            { ...pull, id: 'other-repo:pr:42', repositoryId: state.repositories[0].id }
        )
        const rows = rangeActivities(state, '2026-10-05', '2026-10-11')
        expect(rows).toHaveLength(4)
        expect(rows.filter((item) => item.kind === 'change-request')).toHaveLength(2)
        expect(rows.find((item) => item.id === pull.id)?.date).toBe('2026-10-09T10:00:00Z')
        expect(rows.map((item) => item.id)).toContain('commit')
        expect(rows.map((item) => item.id)).toContain('review')
    })

    it('includes closed-without-merge milestones even when the PR has no commits that week', () => {
        const { state, pull } = stateWithPull()
        state.activities = [pull]
        pull.date = '2026-10-02T10:00:00Z'
        pull.changeRequest = {
            status: 'closed',
            openedAt: '2026-09-30T10:00:00Z',
            commitDates: [],
            closedAt: '2026-10-09T12:00:00Z'
        }
        expect(rangeActivities(state, '2026-10-05', '2026-10-11')).toMatchObject([
            { id: pull.id, kind: 'change-request', date: '2026-10-09T12:00:00Z', changeRequest: { status: 'closed' } }
        ])
    })

    it('groups legacy records and isolated milestones using a real stored ID', () => {
        const { state, pull } = stateWithPull()
        pull.changeRequest = undefined
        state.activities[1].date = '2026-10-05T10:00:00Z'
        state.activities[2].date = '2026-10-09T10:00:00Z'
        state.activities[2].title = 'Merged #42 Keep uploads safe'
        expect(rangeActivities(state, '2026-10-05', '2026-10-11')).toHaveLength(1)
        state.activities = state.activities.slice(1)
        expect(rangeActivities(state, '2026-10-05', '2026-10-11')).toMatchObject([
            { id: `${pull.id}:merged`, kind: 'change-request', title: '#42 Keep uploads safe' }
        ])
    })

    it('uses the journal timezone for milestones and excludes removed repositories', () => {
        const { state, pull } = stateWithPull()
        state.settings.timezone = 'America/New_York'
        state.activities = [pull]
        pull.date = '2026-10-05T02:00:00Z'
        pull.changeRequest = {
            status: 'open',
            openedAt: pull.date,
            commitDates: ['2026-10-12T03:59:59Z']
        }
        expect(rangeActivities(state, '2026-10-05', '2026-10-11')[0].date).toBe('2026-10-12T03:59:59Z')
        state.repositories.find((repo) => repo.id === pull.repositoryId)!.removed = true
        expect(rangeActivities(state, '2026-10-05', '2026-10-11')).toEqual([])
    })

    it('keeps current PR rows and counts independent of previous-source canonical grouping', () => {
        const { state, pull } = stateWithPull()
        state.activities.unshift({ ...pull, id: 'previous-pr', previousSource: true, title: 'Previous source PR' })
        const projection = projectActivityRange(state, '2026-10-05', '2026-10-11')
        expect(projection.select().items.map((item) => item.id)).toEqual([pull.id])
        expect(projection.select().counts).toEqual({ all: 1, commit: 0, 'change-request': 1 })
        expect(projection.select({ kind: 'previous' }).items.map((item) => item.id)).toEqual(['previous-pr'])
        expect(projection.select().items.map((item) => item.id)).toEqual([pull.id])
    })
})
