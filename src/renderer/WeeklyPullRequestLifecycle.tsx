import {
    ChevronRight,
    ExternalLink,
    GitCommitHorizontal,
    GitMerge,
    GitPullRequest,
    GitPullRequestClosed
} from 'lucide-react'
import { localDate, type Activity, type State } from '../shared/model'
import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { useRowHover } from './use-row-hover'
import { activityProvider } from './activity-details'
import { offsetDay } from './hub-model'
import { capturedRequestCommits, changeRequestContext } from './pull-request'
import { commitDestination } from './pr-week-destination'
import './weekly-pull-request-lifecycle.css'

interface Props {
    activity: Activity
    state: State
    week: string
    onCommit: (activity: Activity) => void
    surface: 'hub' | 'workspace'
}

const calendarDate = (day: string) => new Date(day + 'T12:00:00Z')
const dateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const rangeLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
})
const icons = { Commit: GitCommitHorizontal, Opened: GitPullRequest, Closed: GitPullRequestClosed, Merged: GitMerge }
interface Entry {
    kind: keyof typeof icons
    date: string
    captured?: Activity
}

function LifecycleList({ children }: { children: ReactNode }) {
    const { root, style, handlers } = useRowHover(':is(a, button).pr-week-row', children)
    return (
        <div className="activity-hover" ref={root} {...handlers}>
            <motion.span className="activity-hover-highlight" style={style} aria-hidden="true" />
            <ol className="pr-week-list">{children}</ol>
        </div>
    )
}

export function WeeklyPullRequestLifecycle({ activity, state, week, onCommit, surface }: Props) {
    const context = changeRequestContext(activity, state.activities)
    const day = (date: string) => (date.length === 10 ? date : localDate(new Date(date), state.settings.timezone))
    const end = offsetDay(week, 6)
    const inWeek = (date: string) => day(date) >= week && day(date) <= end
    const entries: Entry[] = []
    const commitsByInstant = capturedRequestCommits(context.canonical, state.activities)
    for (const date of context.commitDates) {
        if (!inWeek(date) && date !== context.latestCommitAt) continue
        const commits = commitsByInstant.get(Date.parse(date))
        if (commits) {
            for (const captured of commits) entries.push({ kind: 'Commit', date, captured })
        } else entries.push({ kind: 'Commit', date })
    }
    for (const [kind, date] of [
        ['Opened', context.openedAt],
        ['Merged', context.mergedAt],
        ['Closed', context.mergedAt ? undefined : context.closedAt]
    ] as const) {
        if (date) entries.push({ kind, date })
    }
    entries.sort((a, b) => day(a.date).localeCompare(day(b.date)) || Date.parse(a.date) - Date.parse(b.date))
    const firstWeekly = entries.findIndex((entry) => inWeek(entry.date))
    const period = rangeLabel.formatRange(calendarDate(week), calendarDate(end))
    const provider = activityProvider(activity)
    const repository = state.repositories.find((repo) => repo.id === activity.repositoryId)
    return (
        <section
            className={'pr-week hub-detail-section pr-week-' + surface}
            aria-label={provider === 'gitlab' ? 'Merge request lifecycle' : 'Pull request lifecycle'}
        >
            <div className="pr-week-heading">
                <h3>Lifecycle</h3>
                {firstWeekly === 0 && <span>{period}</span>}
            </div>
            {entries.length ? (
                <LifecycleList>
                    {entries.map(({ kind, date, captured }, index) => {
                        const link =
                            kind === 'Commit' && !captured
                                ? commitDestination(activity.url, repository?.remote)
                                : undefined
                        const weekly = inWeek(date)
                        const displayDate = day(date).slice(0, 4) === week.slice(0, 4) ? dateLabel : rangeLabel
                        const lifecycleTitle = {
                            Commit: weekly ? 'Commit date recorded' : 'Latest recorded commit',
                            Opened: 'Opened ' + (provider === 'gitlab' ? 'merge request' : 'pull request'),
                            Closed: 'Closed without merging',
                            Merged: 'Merged ' + (provider === 'gitlab' ? 'merge request' : 'pull request')
                        }
                        const Icon = icons[kind]
                        const timestamp = <time dateTime={date}>{displayDate.format(calendarDate(day(date)))}</time>
                        const content = (
                            <>
                                <span className="activity-row-node">
                                    <Icon size={15} strokeWidth={1.5} aria-hidden="true" />
                                </span>
                                <span className="activity-row-content">
                                    <span className="activity-row-title">
                                        {captured?.title ?? lifecycleTitle[kind]}
                                    </span>
                                    <span className="activity-row-meta">
                                        {timestamp}
                                        {captured && (
                                            <>
                                                <span>{captured.author}</span>
                                                {captured.sha && (
                                                    <code className="activity-row-reference">
                                                        {captured.sha.slice(0, 7)}
                                                    </code>
                                                )}
                                            </>
                                        )}
                                    </span>
                                </span>
                                {captured ? (
                                    <ChevronRight
                                        className="pr-week-action pr-week-forward"
                                        size={16}
                                        aria-hidden="true"
                                    />
                                ) : link ? (
                                    <ExternalLink className="pr-week-action" size={14} aria-hidden="true" />
                                ) : null}
                                {(captured || link) && (
                                    <span className="activity-row-kind">
                                        {captured ? 'Open commit in Gitorian' : link?.label}
                                    </span>
                                )}
                            </>
                        )
                        return (
                            <li
                                key={`${kind}:${date}:${index}`}
                                data-kind={kind.toLowerCase()}
                                data-week={weekly ? true : undefined}
                                data-week-start={index === firstWeekly ? true : undefined}
                            >
                                {firstWeekly > 0 && index === firstWeekly && (
                                    <p className="pr-week-caption">
                                        <strong>Selected week</strong>
                                        <span>{period}</span>
                                    </p>
                                )}
                                {!weekly && index > 0 && inWeek(entries[index - 1].date) && (
                                    <p className="pr-week-caption">Later activity</p>
                                )}
                                {captured ? (
                                    <button type="button" className="pr-week-row" onClick={() => onCommit(captured)}>
                                        {content}
                                    </button>
                                ) : link ? (
                                    <a
                                        className="pr-week-row"
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        {content}
                                    </a>
                                ) : (
                                    <div className="pr-week-row">{content}</div>
                                )}
                            </li>
                        )
                    })}
                </LifecycleList>
            ) : (
                <p className="hub-detail-muted">No recorded commits or lifecycle events in this week.</p>
            )}
        </section>
    )
}
