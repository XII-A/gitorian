import type { Activity } from '../shared/model'

export function changeRequestNumber(activity: Activity) {
    return activity.remoteSource?.number ?? activity.changeRequestId?.match(/(?:^|[:/])(\d+)$/)?.[1]
}

export function isPullRequest(activity: Activity) {
    return activity.kind === 'change-request' || activity.kind === 'opened' || activity.kind === 'merged'
}

export function changeRequestKey(activity: Activity) {
    return JSON.stringify([
        activity.repositoryId,
        activity.changeRequestId ?? activity.id.replace(/:(opened|merged)$/, '')
    ])
}

export function capturedRequestCommits(request: Activity, activities: Activity[]) {
    const requestId = request.changeRequestId ?? request.id.replace(/:(opened|merged)$/, '')
    const byInstant = new Map<number, Activity[]>()
    for (const item of activities) {
        if (
            item.kind !== 'commit' ||
            item.repositoryId !== request.repositoryId ||
            (item.changeRequestId !== requestId && item.changeRequestId !== request.id)
        )
            continue
        const instant = Date.parse(item.date)
        const commits = byInstant.get(instant)
        if (commits) commits.push(item)
        else byInstant.set(instant, [item])
    }
    return byInstant
}

export function changeRequestContext(activity: Activity, activities: Activity[]) {
    const key = changeRequestKey(activity)
    const related = activities.filter((item) => isPullRequest(item) && changeRequestKey(item) === key)
    const canonical =
        related.find((item) => item.kind === 'change-request') ??
        related.reduce((latest, item) => (item.date > latest.date ? item : latest), activity)
    const metadata = activity.changeRequest ?? canonical.changeRequest
    const openedAt = metadata?.openedAt ?? related.find((item) => item.kind === 'opened')?.date
    const mergedAt = metadata?.mergedAt ?? related.find((item) => item.kind === 'merged')?.date
    const commitDates = metadata?.commitDates ?? []
    const latestCommitAt = [...commitDates].sort().at(-1)
    return {
        canonical,
        status: metadata?.status ?? (mergedAt || activity.kind === 'merged' ? 'merged' : undefined),
        openedAt,
        mergedAt,
        closedAt: metadata?.closedAt,
        commitDates,
        latestCommitAt,
        dates: [...related.map((item) => item.date), ...commitDates, openedAt, metadata?.closedAt, mergedAt].filter(
            (date): date is string => !!date && (!openedAt || date >= openedAt)
        )
    }
}
