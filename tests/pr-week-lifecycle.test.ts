import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { PullRequestLifecycle } from '../src/renderer/PullRequestLifecycle'
import { WeeklyPullRequestLifecycle } from '../src/renderer/WeeklyPullRequestLifecycle'
import { sampleState } from './workspace-fixture'

const week = '2026-10-05'
it.each([
    ['2026-10-05', '2026-10-08', false, false, true],
    ['2026-10-05', '2026-10-12', false, true, true],
    ['2026-09-29', '2026-10-08', true, false, false],
    ['2026-09-29', '2026-10-12', false, false, false]
] as const)(
    'places the week label for an opening on %s and a final commit on %s',
    (openedAt, latest, divider, later, headingPeriod) => {
        const state = sampleState(week)
        const activity = { ...state.activities[8], changeRequest: { openedAt, commitDates: [latest] } }
        const commit = {
            ...state.activities[0],
            repositoryId: activity.repositoryId,
            date: latest,
            changeRequestId: activity.changeRequestId,
            contextOnly: true
        }
        state.activities = [activity, { ...commit, changeRequestId: 'unrelated', title: 'Unrelated message' }, commit]
        const html = renderToStaticMarkup(
            createElement(WeeklyPullRequestLifecycle, {
                activity,
                state,
                week,
                onCommit: () => undefined,
                surface: 'hub'
            })
        )
        const [heading, list] = html.split('<ol')
        expect(heading.includes('Oct 5')).toBe(headingPeriod)
        expect(list.includes('Selected week')).toBe(divider)
        expect(list.includes('Later activity')).toBe(later)
        expect(list).toContain(commit.title)
        expect(list).not.toContain('Unrelated message')
        expect(list).toContain('Open commit in Gitorian')
    }
)

it('shows the captured latest commit title in the detached timeline and falls back for a date-only record', () => {
    const state = sampleState(week)
    const commit = state.activities[0]
    const activity = {
        ...state.activities[8],
        repositoryId: commit.repositoryId,
        changeRequest: { openedAt: week, commitDates: [commit.date] }
    }
    const render = (activities: typeof state.activities) =>
        renderToStaticMarkup(createElement(PullRequestLifecycle, { activity, activities, timezone: 'UTC' }))
    const other = { ...commit, changeRequestId: 'unrelated', title: 'Other request' }
    expect(render([activity, other])).toContain('Latest commit')
    expect(
        render([activity, other, { ...commit, changeRequestId: activity.changeRequestId, contextOnly: true }])
    ).toContain(commit.title)
})
