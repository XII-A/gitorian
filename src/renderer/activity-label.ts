import type { Activity } from '../shared/model'
import { renderEmoji } from './provider-emoji'
import { changeRequestNumber } from './pull-request'

const labels: Record<Activity['kind'], string> = {
    commit: 'Commit',
    'change-request': 'Pull request',
    review: 'Review',
    opened: 'Opened',
    merged: 'Merged'
}

export function activityLabel(activity: Activity) {
    const gitlab = activity.remoteSource?.provider === 'gitlab'
    const pullNumber = changeRequestNumber(activity)
    const reference =
        activity.kind === 'commit'
            ? activity.sha?.slice(0, 7)
            : pullNumber
              ? `${gitlab ? '!' : '#'}${pullNumber}`
              : undefined
    const kind =
        gitlab && activity.kind === 'change-request'
            ? 'Merge request'
            : gitlab && activity.kind === 'review'
              ? 'Review comment'
              : labels[activity.kind]
    const title =
        (activity.kind === 'commit' ? activity.title : renderEmoji(activity.title)).trim() || 'Untitled activity'
    return { kind, reference, title }
}
