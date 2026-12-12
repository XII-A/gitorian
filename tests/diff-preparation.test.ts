import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { initialState, type Command } from '../src/shared/model'
import { scheduleDiffPreparation } from '../src/renderer/diff-preparation'
import { hubActivity } from './hub-fixtures'

beforeEach(() => {
    vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

function detailRequests() {
    const commands: Command[] = []
    const read = (command: Command) => {
        commands.push(command)
        return Promise.resolve(undefined)
    }
    return { commands, read }
}

const patch = 'diff --git a/file.ts b/file.ts\n--- a/file.ts\n+++ b/file.ts\n@@ -1 +1 @@\n-old\n+new\n'
it.each([
    { name: 'unversioned', revision: undefined, diffRevision: undefined, text: patch },
    { name: 'outdated', revision: 'next', diffRevision: 'previous', text: patch },
    { name: 'combined', revision: 'same', diffRevision: 'same', text: 'diff --cc file.ts\ncombined changes' }
])('requests current evidence when the cached PR patch is $name', async ({ revision, diffRevision, text }) => {
    const state = initialState()
    const activity = hubActivity(0, { kind: 'change-request', revision, diffRevision })
    state.diffs[activity.id] = text
    const { commands, read } = detailRequests()
    scheduleDiffPreparation(state, activity, read, true)
    await vi.advanceTimersByTimeAsync(120)
    expect(commands).toEqual([{ type: 'details', activityId: activity.id, content: 'diff', cachedOnly: false }])
})

it('reuses a matching PR patch without another detail request', async () => {
    const state = initialState()
    const activity = hubActivity(0, { kind: 'change-request', revision: 'current', diffRevision: 'current' })
    state.diffs[activity.id] = patch
    const { commands, read } = detailRequests()
    scheduleDiffPreparation(state, activity, read, true)
    await vi.advanceTimersByTimeAsync(120)
    expect(commands).toEqual([])
})

it('cancels abandoned intent and limits speculative reads to local evidence', async () => {
    const state = initialState()
    const activity = hubActivity()
    const { commands, read } = detailRequests()
    const cancel = scheduleDiffPreparation(state, activity, read)
    cancel()
    await vi.advanceTimersByTimeAsync(200)
    expect(commands).toEqual([])
    scheduleDiffPreparation(state, activity, read)
    await vi.advanceTimersByTimeAsync(100)
    expect(commands).toEqual([{ type: 'details', activityId: activity.id, content: 'diff', cachedOnly: true }])
})
