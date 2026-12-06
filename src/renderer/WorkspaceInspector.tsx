import { renderEmoji } from './provider-emoji'
import { EmptyState } from './components/arc/empty-state/empty-state'
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle'
import { readableError } from './background-work'
import { useEffect, useId, useMemo, useRef, useState, type Ref } from 'react'
import type { Activity, Command, Reply, State, InspectorTab } from '../shared/model'
import { Button } from './components/arc/button/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/arc/tabs/tabs'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { WorkspaceIcon } from './components/WorkspaceIcon'
import { DiffViewer } from './DiffViewer'
import { ActivityDetails } from './ActivityDetails'
import { RelatedActivities } from './RelatedActivities'
import { DiffSkeleton } from './DiffSkeleton'
import { PullRequestStatus } from './PullRequestLifecycle'
import { isPullRequest } from './pull-request'
import { Badge } from './components/arc/badge/badge'
import { activityLink } from './workspace-model'
import { activityProvider } from './activity-details'
import { hasCachedDetails } from './activity-cache'
import { hasFileStatistics } from '../shared/change-statistics'
import { scheduleDiffPreparation } from './diff-preparation'

interface Props {
    week?: string
    state: State
    activity: Activity
    run: (command: Command) => Promise<Reply | undefined>
    loading?: boolean
    error?: string
    reference?: boolean
    canCite?: boolean
    tab: InspectorTab
    onTabChange: (tab: InspectorTab) => void
    headingRef?: Ref<HTMLHeadingElement>
    citationStatus?: string
    onCite: () => void
    onPopout?: (tab: InspectorTab) => void
    onClose?: () => void
    onInspect?: (activity: Activity, tab?: 'diff' | 'details') => void
}
export function WorkspaceInspector({
    week,
    state,
    activity,
    run,
    loading,
    error,
    reference,
    canCite,
    tab,
    onTabChange,
    headingRef,
    citationStatus,
    onCite,
    onPopout,
    onClose,
    onInspect
}: Props) {
    const [diffActivity, setDiffActivity] = useState(tab === 'diff' ? activity.id : undefined)
    const preparationRef = useRef({ state, activity, run })
    preparationRef.current = { state, activity, run }
    useEffect(() => {
        const { state, activity, run } = preparationRef.current
        return scheduleDiffPreparation(state, activity, run, true)
    }, [activity.id, activity.revision, activity.sourceVersion, state.restoreId])
    const titleId = useId()
    useEffect(() => {
        if (tab === 'diff') setDiffActivity(activity.id)
    }, [activity.id, tab])
    const repository = state.repositories.find((repo) => repo.id === activity.repositoryId)
    const related = useMemo(
        () =>
            state.activities.filter(
                (item) =>
                    item.id !== activity.id &&
                    !item.contextOnly &&
                    item.repositoryId === activity.repositoryId &&
                    ((activity.changeRequestId && item.changeRequestId === activity.changeRequestId) ||
                        item.branches.some(
                            (branch) => branch !== repository?.base && activity.branches.includes(branch)
                        ))
            ),
        [
            state.activities,
            activity.id,
            activity.repositoryId,
            activity.changeRequestId,
            activity.branches,
            repository?.base
        ]
    )
    const url = activityLink(activity, state)
    return (
        <section
            className={`ws-inspector ${reference ? 'ws-inspector-detached' : ''}`}
            aria-labelledby={titleId}
            aria-busy={loading}
        >
            <Tabs
                value={tab}
                variant="underline"
                onValueChange={(value) => {
                    if (value !== 'details' && value !== 'diff' && value !== 'related') return
                    onTabChange(value)
                    if (value === 'diff' && !hasCachedDetails(state, activity)) onInspect?.(activity, 'diff')
                    if (value === 'details' && !hasFileStatistics(activity) && !loading)
                        onInspect?.(activity, 'details')
                }}
                className="ws-inspector-tabs"
            >
                <header className="ws-inspector-header">
                    <div className="ws-inspector-heading">
                        <div className="ws-inspector-summary">
                            <h2
                                id={titleId}
                                ref={headingRef}
                                tabIndex={-1}
                                className="ws-inspector-title"
                                title={activity.kind === 'commit' ? activity.title : renderEmoji(activity.title)}
                            >
                                {activity.kind === 'commit' ? activity.title : renderEmoji(activity.title)}
                            </h2>
                            {(activity.sha || isPullRequest(activity) || activity.kind === 'review') && (
                                <div className="ws-inspector-identity">
                                    {isPullRequest(activity) ? (
                                        <PullRequestStatus activity={activity} activities={state.activities} />
                                    ) : activity.kind === 'review' ? (
                                        <Badge animateChanges={false}>
                                            {activity.remoteSource?.provider === 'gitlab' ? 'Review comment' : 'Review'}
                                        </Badge>
                                    ) : null}
                                    {activity.sha && (
                                        <Badge
                                            className="ws-inspector-commit ws-header-chip"
                                            animateChanges={false}
                                            size="sm"
                                            title={activity.sha}
                                        >
                                            <code>{activity.sha.slice(0, 7)}</code>
                                        </Badge>
                                    )}
                                </div>
                            )}
                        </div>
                        <div>
                            {onPopout && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => onPopout(tab)}
                                    aria-label="Pop out diff"
                                    title="Open in a separate window"
                                >
                                    <WorkspaceIcon name="popout" />
                                    Pop out
                                </Button>
                            )}
                            {onClose && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={onClose}
                                    className={reference ? undefined : 'ws-inspector-close'}
                                    aria-label={reference ? 'Dock back to workspace' : 'Close inspector'}
                                >
                                    <WorkspaceIcon name={reference ? 'back' : 'close'} />
                                    {reference && 'Dock back'}
                                </Button>
                            )}
                        </div>
                    </div>
                    <TabsList aria-label="Activity information" className="ws-inspector-tab-list" edgeToEdge>
                        <TabsTrigger value="details">Details</TabsTrigger>
                        <TabsTrigger value="diff">Diff</TabsTrigger>
                        <TabsTrigger value="related">
                            Related{' '}
                            <Badge className="ws-header-chip" size="sm" animateChanges={false}>
                                {related.length}
                            </Badge>
                        </TabsTrigger>
                    </TabsList>
                </header>
                <div className="ws-inspector-panels">
                    <TabsContent
                        value="diff"
                        className="ws-inspector-diff"
                        forceMount={diffActivity === activity.id ? true : undefined}
                        inert={tab !== 'diff'}
                        aria-hidden={tab !== 'diff'}
                    >
                        {state.diffs[activity.id] === undefined && (loading || error) ? (
                            loading ? (
                                <DiffSkeleton />
                            ) : (
                                <ScrollArea
                                    className="ws-diff-state"
                                    viewportClassName="ws-diff-state-viewport"
                                    label="Diff status"
                                    fade={0}
                                >
                                    <div role="status">
                                        <EmptyState
                                            iconVariant="plain"
                                            icon={
                                                <WarningCircleIcon
                                                    size={32}
                                                    weight="bold"
                                                    className="ws-diff-error-icon"
                                                />
                                            }
                                            title="Changes couldn't be loaded"
                                            description={readableError(error!)}
                                            action={
                                                <>
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        onClick={() => onInspect?.(activity, 'diff')}
                                                    >
                                                        Retry
                                                    </Button>
                                                    {url && (
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => run({ type: 'open', url })}
                                                        >
                                                            Open on{' '}
                                                            {activityProvider(activity) === 'gitlab'
                                                                ? 'GitLab'
                                                                : 'GitHub'}
                                                        </Button>
                                                    )}
                                                </>
                                            }
                                        />
                                    </div>
                                </ScrollArea>
                            )
                        ) : state.diffs[activity.id] === undefined ? (
                            <div className="ws-diff-loading" role="status">
                                Changes have not been loaded.
                            </div>
                        ) : (
                            <>
                                {loading && (
                                    <p className="ws-diff-notice" role="status">
                                        Refreshing changes...
                                    </p>
                                )}
                                {error && !loading && (
                                    <div className="ws-diff-notice" role="status">
                                        <p>Changes could not be refreshed. Showing cached changes.</p>
                                        <Button variant="ghost" size="sm" onClick={() => onInspect?.(activity, 'diff')}>
                                            Retry
                                        </Button>
                                    </div>
                                )}
                                {activity.kind === 'change-request' &&
                                    activity.diffRevision !== activity.revision &&
                                    !error && (
                                        <p className="ws-diff-notice">Showing changes from an earlier revision.</p>
                                    )}
                                <DiffViewer
                                    provider={activityProvider(activity)}
                                    key={activity.id}
                                    text={state.diffs[activity.id]}
                                    onOpenSource={
                                        url
                                            ? () => {
                                                  void run({ type: 'open', url })
                                              }
                                            : undefined
                                    }
                                    preferences={state.settings.diff}
                                    onPreferencesChange={(preferences) => {
                                        void run({ type: 'diffPreferences', preferences })
                                    }}
                                    detached={reference}
                                />
                            </>
                        )}
                    </TabsContent>
                    <TabsContent value="details">
                        <ScrollArea className="ws-inspector-scroll" label="Activity details" fade={16}>
                            <div className="ws-details-content">
                                <ActivityDetails
                                    activity={activity}
                                    state={state}
                                    week={week}
                                    surface="workspace"
                                    sourceAction={
                                        url && (
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => run({ type: 'open', url })}
                                            >
                                                Open in {activityProvider(activity) === 'gitlab' ? 'GitLab' : 'GitHub'}
                                                <WorkspaceIcon name="popout" />
                                            </Button>
                                        )
                                    }
                                    onCommit={(item) => onInspect?.(item, 'details')}
                                    loading={loading}
                                    error={!hasFileStatistics(activity) ? error : undefined}
                                    onRetry={() => onInspect?.(activity, 'details')}
                                />
                            </div>
                        </ScrollArea>
                    </TabsContent>
                    <TabsContent value="related">
                        <RelatedActivities
                            key={activity.id}
                            activities={related}
                            repositoryName={repository?.name ?? 'Repository'}
                            onInspect={onInspect}
                        />
                    </TabsContent>
                </div>
            </Tabs>
            {!reference && !activity.contextOnly && (
                <footer className="ws-inspector-footer">
                    <span role="status">
                        {citationStatus ||
                            (canCite
                                ? 'Insert a reference to this activity in your entry.'
                                : 'Start a draft to cite this change.')}
                    </span>
                    <Button variant="secondary" size="sm" disabled={!canCite} onClick={onCite}>
                        Cite in entry
                    </Button>
                </footer>
            )}
        </section>
    )
}
