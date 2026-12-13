import type { State } from '../shared/model'

export function activitySources(state: State) {
    const repositories = new Set(state.repositories.filter((repo) => !repo.removed).map((repo) => repo.id))
    return Object.entries(state.acquisition ?? {}).filter(
        ([key]) => key === 'notion' || repositories.has(key.slice(key.indexOf(':') + 1))
    )
}

export function activityUpdating(state: State) {
    return activitySources(state).some(
        ([, status]) => status.status === 'running' || (status.status === 'idle' && !!status.windowEnd)
    )
}

export function actionableSources(state: State) {
    return activitySources(state).filter(
        ([, status]) => status.status !== 'idle' || !!status.error || !!status.windowEnd
    )
}

export function sourceProblems(state: State) {
    return activitySources(state).filter(([, status]) => status.status === 'error' || status.pauseReason === 'folder')
}

export function readableError(error: string) {
    if (/401|unauthorized|bad credentials|authentication/i.test(error))
        return 'Your connection needs to be renewed. Reconnect in Settings.'
    if (/rate.limit|429|throttl/i.test(error))
        return 'The provider has limited requests. Try again when the limit resets.'
    if (/403|forbidden|permission|access denied/i.test(error))
        return 'Access was denied. Check your account permissions.'
    if (/404|not found|no longer available|does not exist/i.test(error))
        return 'The source could not be found. Check its location and access in Settings.'
    if (/network|fetch failed|timeout|timed out|ENOTFOUND|ECONN/i.test(error))
        return 'The source could not be reached. Check your connection and retry.'
    if (/406|too large|size limit|unavailable.*diff|diff.*unavailable/i.test(error))
        return 'These changes cannot be displayed here. Open the source to view them.'
    return 'The request could not be completed. Retry or check the source in Settings.'
}

export function importNotice(job: State['repositoryImport'], repositoryListVisible = false) {
    if (!job || job.status === 'running') return
    if (job.status === 'error')
        return { type: 'error', title: 'Import failed', description: 'Check folder access and try again.' } as const
    if (job.status === 'cancelled')
        return { type: 'info', title: 'Import stopped', description: 'Choose the folder again to continue.' } as const
    const skipped = job.skipped ?? job.skippedItems?.length
    if (skipped || /skipped/i.test(job.message ?? '')) {
        if (repositoryListVisible && job.skippedItems?.length) return
        return {
            type: 'warning',
            title: skipped
                ? skipped === 1
                    ? '1 folder skipped'
                    : `${skipped} folders skipped`
                : 'Some folders were skipped',
            description: skipped === 1 ? 'Check the folder and try again.' : 'Check the folders and try again.'
        } as const
    }
    if (!repositoryListVisible) return { type: 'success', title: 'Import complete' } as const
}
