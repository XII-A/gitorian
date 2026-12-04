import { isPullRequest } from './pull-request'
import { WorkspaceContextMenu } from './WorkspaceContextMenu'
import { ActivityFilterStrip } from './ActivityFilterStrip'
import { AppUpdateButton } from './AppUpdates'
import { ActivitySourcesButton } from './ActivitySourcesButton'
import { Alert } from './components/arc/alert/alert'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Activity, Command, Reply, State, InspectorTab } from '../shared/model'
import { localDate, shiftWeek, weekOf } from '../shared/model'
import { offsetDay, journalWeek } from './hub-model'
import { useActivityProjection } from './use-activity-projection'
import { Tooltip } from './components/arc/tooltip/tooltip'
import { Button } from './components/arc/button/button'
import { DateRangePicker } from './components/arc/date-range-picker/date-range-picker'
import { Combobox } from './components/arc/combobox/combobox'
import { TagInput } from './components/arc/tag-input/tag-input'
import { Dialog, DialogContent } from './components/arc/dialog/dialog'
import SegmentedControl from './components/arc/segmented-control/segmented-control'
import { WorkspaceIcon } from './components/WorkspaceIcon'
import { shortcuts } from './journal-shortcuts'
import { JournalCommandPalette } from './JournalCommandPalette'
import { sourceProblems } from './background-work'
import { ArrowLeft, ChevronLeft, ChevronRight, GitBranch, Layers, RefreshCw, Settings } from 'lucide-react'
import { WorkspaceDraft } from './WorkspaceDraft'
import type { EditorHandle } from './Editor'
import { localCitationHref } from '../shared/citation'
import { WorkspaceInspector } from './WorkspaceInspector'
import { activityDragType, activityLink, dateKey, dateValue, formatDay } from './workspace-model'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { ExpandingSearch } from './components/arc/expanding-search/expanding-search'
import { ActivityChart } from './ActivityChart'
import { WorkspaceActivityList } from './WorkspaceActivityList'
import { ActivityDayFilter, useActivityDays } from './ActivityDays'
import { ProjectFilter } from './ProjectFilter'
import { hasCachedDetails } from './activity-cache'
import { Breadcrumb } from './components/arc/breadcrumb/breadcrumb'
import { HeaderAtmosphere } from './HeaderAtmosphere'
import './workspace.css'
import { useActivityRefresh } from './use-activity-refresh'
import { useWeekHistory } from './use-week-history'
import { useWindowHoverExclusion } from './use-window-hover-exclusion'

function BrowseHistoryIcon() {
    return <WorkspaceIcon name="branch" width="14" height="14" />
}

function ClearHistoryIcon() {
    return <WorkspaceIcon name="close" width="14" height="14" />
}

interface Props {
    commandsOpen: boolean
    setCommandsOpen: (open: boolean) => void
    state: State
    notionConnected: boolean
    run: (command: Command) => Promise<Reply | undefined>
    initialWeek: string
    initialActivity?: string
    initialWrite?: boolean
    onBack: (week: string) => void
    onSources: () => void
    onSettings: () => void
}
export function Workspace({
    commandsOpen,
    setCommandsOpen,
    state,
    notionConnected,
    run,
    initialWeek,
    initialActivity,
    initialWrite = false,
    onBack,
    onSources,
    onSettings
}: Props) {
    const [week, setWeek] = useState(initialWeek)
    const dayFilter = useActivityDays(week)
    const writingWeek = useRef(initialWrite ? initialWeek : undefined)
    useEffect(() => {
        if (week !== initialWeek) writingWeek.current = undefined
    }, [week, initialWeek])
    const breadcrumb = useRef<HTMLDivElement>(null)
    useWindowHoverExclusion(breadcrumb)
    const [project, setProject] = useState('all')
    const [branch, setBranch] = useState('all')
    const [kind, setKind] = useState('all')
    const [authors, setAuthors] = useState<string[]>([])
    const activityViewport = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
        // A new result set starts at the top before paint. Background refreshes keep their position.
        activityViewport.current?.scrollTo({ top: 0, behavior: 'instant' })
    }, [week, project, branch, kind, authors, dayFilter.day])
    const [searchExpanded, setSearchExpanded] = useState(false)
    const [inspectionTab, setInspectionTab] = useState<InspectorTab>('details')
    const [publishTarget, setPublishTarget] = useState<HTMLElement | null>(null)
    const [selectedId, setSelectedId] = useState(initialActivity)
    const [compactInspector, setCompactInspector] = useState(false)
    const [detailBusy, setDetailBusy] = useState(false)
    const [detailError, setDetailError] = useState('')
    const [focus, setFocus] = useState(false)
    const [historyOpen, setHistoryOpen] = useState(false)
    const historyButton = useRef<HTMLButtonElement>(null)
    const [historyMode, setHistoryMode] = useState('introduced')
    const [historyError, setHistoryError] = useState('')
    const [historyBusy, setHistoryBusy] = useState(false)
    const [canCite, setCanCite] = useState(false)
    const editor = useRef<EditorHandle>(null)
    const inspectorHeading = useRef<HTMLHeadingElement>(null)
    const [notice, setNotice] = useState('')
    const [detached, setDetached] = useState<string>()
    const channel = useRef<BroadcastChannel | undefined>(undefined)
    const dockActivity = (activityId: string) => {
        channel.current?.postMessage({ type: 'close', activityId })
        setDetached(undefined)
    }
    const requestId = useRef(0)
    const inspectionState = useRef(state)
    inspectionState.current = state
    const inspect = useCallback(
        async (item: Activity, tab: 'diff' | 'details' = 'details', keepInspector = false) => {
            const id = ++requestId.current
            setCompactInspector(keepInspector || isPullRequest(item))
            setSelectedId(item.id)
            setInspectionTab(tab)
            setDetailError('')
            if (hasCachedDetails(inspectionState.current, item, tab === 'details' ? 'files' : 'diff')) {
                setDetailBusy(false)
                return
            }
            setDetailBusy(true)
            const reply = await run({
                type: 'details',
                activityId: item.id,
                content: tab === 'details' ? 'files' : 'diff'
            })
            if (requestId.current !== id) return
            if (!reply || reply.detailError)
                setDetailError(reply?.detailError ?? 'Could not load these changes. Retry loading the activity.')
            setDetailBusy(false)
        },
        [run]
    )
    const projection = useActivityProjection(state, week, offsetDay(week, 6))
    const initialInspected = useRef(false)
    useEffect(() => {
        if (!initialActivity || initialInspected.current) return
        const activity = state.activities.find((item) => item.id === initialActivity)
        if (activity) {
            const placement = projection.items.find((item) => item.id === activity.id)
            dayFilter.setDay(localDate(new Date(placement?.date ?? activity.date), state.settings.timezone))
            initialInspected.current = true
            void inspect(activity)
        }
    }, [initialActivity, state.activities, inspect, dayFilter, projection, state.settings.timezone])
    const selected = state.activities.find((item) => item.id === selectedId)
    const items = projection.items
    const searchItems = useMemo(
        () =>
            searchExpanded
                ? items.map((item) => ({
                      id: item.id,
                      title: item.title,
                      group: state.repositories.find((repo) => repo.id === item.repositoryId)?.name,
                      meta: `${formatDay(localDate(new Date(item.date), state.settings.timezone))} · ${item.sha?.slice(0, 7) ?? item.kind}`,
                      keywords: [item.sha ?? '', item.description, ...item.branches],
                      icon: <WorkspaceIcon name={item.kind === 'commit' ? 'commit' : 'change-request'} />
                  }))
                : [],
        [searchExpanded, items, state.repositories, state.settings.timezone]
    )
    const selection = useMemo(
        () => projection.select({ project, day: dayFilter.day, branch, kind, authors }),
        [projection, project, dayFilter.day, branch, kind, authors]
    )
    const currentWeek = weekOf(new Date(), state.settings)
    const cite = useCallback(
        (activity: Activity, point?: { left: number; top: number }) => {
            if (!canCite) {
                setNotice('Open or create an editable draft to add a citation.')
                return
            }
            const title = activity.title.trim() || 'Untitled activity'
            editor.current?.cite(
                activity.sha ? `${title} (${activity.sha.slice(0, 7)})` : title,
                activityLink(activity, state) ?? localCitationHref(activity.id),
                point
            )
        },
        [canCite, state]
    )
    useEffect(() => {
        const bus = new BroadcastChannel('gitorian-workspace-reference')
        channel.current = bus
        bus.onmessage = (event: MessageEvent<unknown>) => {
            const data = event.data
            if (!data || typeof data !== 'object' || !('activityId' in data) || typeof data.activityId !== 'string')
                return
            const activity = state.activities.find((item) => item.id === data.activityId)
            if (!activity || !('type' in data)) return
            if (data.type === 'cite') {
                const accepted = canCite && items.some((item) => item.id === activity.id)
                if (accepted) cite(activity)
                bus.postMessage({ type: 'citation-result', activityId: activity.id, accepted })
            }
            if (data.type === 'dock') {
                setDetached(undefined)
                setCompactInspector((compact) => compact || isPullRequest(activity))
                setSelectedId(activity.id)
            }
        }
        return () => {
            bus.close()
            channel.current = undefined
        }
    }, [state, items, cite, canCite])
    const changeWeek = (value: string) => {
        setCommandsOpen(false)
        setWeek(value)
        setSelectedId(undefined)
        setDetached(undefined)
        setDetailError('')
        setNotice('')
        const url = new URL(window.location.href)
        url.searchParams.set('week', value)
        window.history.replaceState({}, '', url)
    }
    const popout = async (tab: InspectorTab) => {
        if (!selected) return
        setInspectionTab(tab)
        if (navigator.userAgent.includes('Electron/')) {
            const reply = await run({ type: 'popout', kind: 'activity', id: selected.id, tab })
            if (reply) setDetached(selected.id)
        } else {
            const url = new URL(window.location.href)
            url.search = ''
            url.searchParams.set('reference', 'activity')
            url.searchParams.set('id', selected.id)
            url.searchParams.set('tab', tab)
            const popup = window.open(url, `gitorian-${selected.id}`, 'popup,width=1400,height=900')
            if (popup) setDetached(selected.id)
            else setNotice('The browser blocked the window. Allow pop-ups for this app and try again.')
        }
    }
    const { refresh, refreshLabel, refreshing } = useActivityRefresh(
        run,
        week,
        offsetDay(week, 6),
        state.settings.timezone
    )
    const focusLabel = focus ? 'Show activity panels' : 'Focus on writing'
    const loadingWeek = useWeekHistory(state, run, week)
    const emptyActivityAction = useCallback(() => {
        dayFilter.setDay('all')
        setProject('all')
        setBranch('all')
        setKind('all')
        setAuthors([])
        if (!items.length) void refresh()
    }, [items.length, refresh, dayFilter])
    const browse = async () => {
        if (project === 'all' || branch === 'all') return
        setHistoryBusy(true)
        setHistoryError('')
        const result = await run({
            type: 'history',
            repositoryId: project,
            branch,
            view: historyMode === 'history' ? 'history' : 'introduced',
            author: authors,
            since: week
        })
        if (!result) setHistoryError('Could not load branch history. Check the repository and try again.')
        setHistoryBusy(false)
        if (result) setHistoryOpen(false)
    }
    const inspector =
        selected && detached !== selected.id ? (
            <WorkspaceInspector
                week={week}
                state={state}
                activity={selected}
                run={run}
                loading={detailBusy}
                error={detailError}
                canCite={canCite}
                tab={inspectionTab}
                onTabChange={setInspectionTab}
                headingRef={inspectorHeading}
                onCite={() => cite(selected)}
                onInspect={(item, tab) => {
                    if (item.id === detached) dockActivity(item.id)
                    void inspect(item, tab, compactInspector)
                    if (item.id !== selected.id) requestAnimationFrame(() => inspectorHeading.current?.focus())
                }}
                onPopout={popout}
                onClose={() => setSelectedId(undefined)}
            />
        ) : undefined
    return (
        <WorkspaceContextMenu>
            <main
                aria-label="Writing workspace"
                className="writing-workspace"
                data-layout="three-panes"
                data-focus={focus}
            >
                <HeaderAtmosphere surface="workspace" />
                <header className="ws-topbar" aria-label="Date range and journal controls">
                    <div className="ws-heading">
                        <div ref={breadcrumb}>
                            <Breadcrumb
                                ariaLabel="Journal breadcrumb"
                                items={[{ label: 'Hub', onClick: () => onBack(week) }, { label: 'Weekly entry' }]}
                            />
                        </div>
                    </div>
                    <div className="ws-date">
                        <DateRangePicker
                            label="Week"
                            weekStartsOn={state.settings.weekStart}
                            value={{ start: dateValue(week), end: dateValue(offsetDay(week, 6)) }}
                            fixedRangeDays={7}
                            normalizeStart={(date) => dateValue(journalWeek(dateKey(date), state.settings.weekStart))}
                            onChange={(range) => changeWeek(dateKey(range.start))}
                            presets={[0, 1, 2, 3, 4].map((weeksAgo) => ({
                                label:
                                    weeksAgo === 0
                                        ? 'This week'
                                        : weeksAgo === 1
                                          ? 'Last week'
                                          : `${weeksAgo} weeks ago`,
                                range: () => ({
                                    start: dateValue(shiftWeek(currentWeek, -weeksAgo)),
                                    end: dateValue(offsetDay(shiftWeek(currentWeek, -weeksAgo), 6))
                                })
                            }))}
                        />
                    </div>
                    <div className="ws-utilities">
                        <ActivitySourcesButton state={state} onClick={onSources} />
                        <AppUpdateButton />
                        <Tooltip content={refreshLabel} side="bottom">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={refresh}
                                loading={refreshing || loadingWeek}
                                aria-label={refreshLabel}
                            >
                                <WorkspaceIcon name="refresh" width={16} height={16} />
                            </Button>
                        </Tooltip>
                        <Tooltip content={focusLabel} side="bottom">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setFocus((value) => !value)}
                                aria-label={focusLabel}
                                aria-pressed={focus}
                            >
                                <WorkspaceIcon name="focus" width={17} height={17} />
                            </Button>
                        </Tooltip>
                        <div className="ws-publish" ref={setPublishTarget} />
                    </div>
                </header>
                {notice && (
                    <div className="ws-action-notice" role="status">
                        <span>{notice}</span>
                        <Button
                            variant="ghost"
                            size="sm"
                            aria-label="Dismiss notification"
                            onClick={() => setNotice('')}
                        >
                            <WorkspaceIcon name="close" />
                        </Button>
                    </div>
                )}
                <div
                    className="ws-frame"
                    data-inspecting={!!inspector}
                    data-week-inspector={inspector && compactInspector ? true : undefined}
                >
                    <aside className="ws-activity" aria-label="Weekly activity">
                        <div className="ws-activity-intro" data-searching={searchExpanded}>
                            <div className="ws-activity-label">
                                <h2>Activity</h2>
                                <span>
                                    {items.length} events · {new Set(items.map((item) => item.repositoryId)).size}{' '}
                                    projects
                                </span>
                            </div>
                            <ExpandingSearch
                                className="ws-activity-search"
                                label="Search activity"
                                placeholder="Find a change…"
                                expandedWidth="container"
                                onExpandedChange={setSearchExpanded}
                                items={searchItems}
                                suggestions={items.slice(0, 4).map((item) => ({
                                    id: item.id,
                                    title: item.title,
                                    meta: state.repositories.find((repo) => repo.id === item.repositoryId)?.name
                                }))}
                                suggestionsLabel="This week"
                                onSelect={(result) => {
                                    const item = items.find((activity) => activity.id === result.id)
                                    if (item) {
                                        dayFilter.setDay(localDate(new Date(item.date), state.settings.timezone))
                                        void inspect(item, 'details')
                                    }
                                }}
                            />
                        </div>
                        <ActivityChart
                            selectedDay={dayFilter.day}
                            onDayChange={dayFilter.setDay}
                            activities={items}
                            timezone={state.settings.timezone}
                            week={week}
                            className="ws-week-chart"
                        />
                        <ActivityFilterStrip className="ws-activity-filters">
                            {(['all', 'commit', 'change-request'] as const).map((value) => (
                                <Button
                                    key={value}
                                    variant="ghost"
                                    size="sm"
                                    className="ws-filter-chip"
                                    animateContent={false}
                                    aria-pressed={kind === value}
                                    onClick={() => setKind(value)}
                                >
                                    {value === 'all' ? 'All' : value === 'commit' ? 'Commits' : 'Requests & reviews'}
                                    <span>{selection.counts[value]}</span>
                                </Button>
                            ))}
                            <ActivityDayFilter week={week} value={dayFilter.day} onValueChange={dayFilter.setDay} />
                            <div className="ws-filter-scope">
                                <ProjectFilter
                                    repositories={state.repositories}
                                    value={project}
                                    onValueChange={(value) => {
                                        setProject(value)
                                        setBranch('all')
                                    }}
                                />
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="ws-filter-chip ws-history-chip"
                                    animateContent={false}
                                    contentLayout="stack"
                                    ref={historyButton}
                                    onClick={() => {
                                        if (branch !== 'all' || authors.length > 0) {
                                            setProject('all')
                                            setBranch('all')
                                            setAuthors([])
                                            setHistoryMode('introduced')
                                            setHistoryError('')
                                        } else {
                                            setHistoryError('')
                                            setHistoryOpen(true)
                                        }
                                    }}
                                    aria-label={
                                        branch !== 'all' || authors.length > 0
                                            ? branch !== 'all'
                                                ? `Clear ${branch} history filters`
                                                : 'Clear branch history filters'
                                            : 'Browse branch history'
                                    }
                                    title={
                                        branch !== 'all' || authors.length > 0
                                            ? branch !== 'all'
                                                ? `Clear ${branch} history filters`
                                                : 'Clear branch history filters'
                                            : 'Browse branch history'
                                    }
                                    aria-pressed={branch !== 'all' || authors.length > 0}
                                >
                                    <span className="ws-history-content">
                                        {branch !== 'all' || authors.length > 0 ? (
                                            <>
                                                <span className="ws-history-label">
                                                    {branch !== 'all' ? branch : 'History filters'}
                                                </span>
                                                <ClearHistoryIcon />
                                            </>
                                        ) : (
                                            <BrowseHistoryIcon />
                                        )}
                                    </span>
                                </Button>
                            </div>
                        </ActivityFilterStrip>
                        <ScrollArea
                            className="ws-activity-scroll"
                            viewportClassName="ws-activity-viewport"
                            viewportRef={activityViewport}
                            label="Weekly activity list"
                            fade={16}
                        >
                            <WorkspaceActivityList
                                groups={selection.groups}
                                activityCount={selection.matchingCount}
                                dayFilter={dayFilter}
                                repositories={state.repositories}
                                selectedId={selectedId}
                                canCite={canCite}
                                onInspect={inspect}
                                hasActivity={items.length > 0}
                                onEmptyAction={emptyActivityAction}
                                refreshing={refreshing || loadingWeek}
                                refreshLabel={refreshLabel}
                            />
                        </ScrollArea>
                        {detached && (
                            <div className="ws-detached-status">
                                <WorkspaceIcon name="popout" />
                                <span>Diff open in another window.</span>
                                <Button variant="ghost" size="sm" onClick={() => dockActivity(detached)}>
                                    Dock back
                                </Button>
                            </div>
                        )}
                    </aside>
                    <div
                        className="ws-draft-host"
                        onDragOverCapture={(event) => {
                            if (!event.dataTransfer.types.includes(activityDragType)) return
                            event.preventDefault()
                            event.dataTransfer.dropEffect =
                                canCite &&
                                event.target instanceof Element &&
                                event.target.closest('.tiptap[contenteditable="true"]')
                                    ? 'copy'
                                    : 'none'
                        }}
                        onDropCapture={(event) => {
                            if (!event.dataTransfer.types.includes(activityDragType)) return
                            // Claim the insertion but let the editor receive the drop to clear its guide.
                            event.preventDefault()
                            if (
                                !canCite ||
                                !(event.target instanceof Element) ||
                                !event.target.closest('.tiptap[contenteditable="true"]')
                            )
                                return
                            const id = event.dataTransfer.getData(activityDragType)
                            const activity = items.find((item) => item.id === id)
                            if (activity) cite(activity, { left: event.clientX, top: event.clientY })
                        }}
                    >
                        <WorkspaceDraft
                            key={`${state.restoreId ?? 'local'}:${week}`}
                            state={state}
                            week={week}
                            initialWrite={week === writingWeek.current}
                            notionConnected={notionConnected}
                            run={run}
                            editor={editor}
                            publishTarget={publishTarget}
                            onReady={setCanCite}
                            onSettings={onSettings}
                        />
                    </div>
                    {inspector}
                </div>
                <JournalCommandPalette
                    open={commandsOpen}
                    onOpenChange={setCommandsOpen}
                    activities={items}
                    repositories={state.repositories}
                    actions={[
                        {
                            label: 'Back to weekly overview',
                            icon: <ArrowLeft size={16} aria-hidden="true" />,
                            run: () => onBack(week)
                        },
                        {
                            label: focusLabel,
                            shortcut: shortcuts.focus,
                            icon: <WorkspaceIcon name="focus" width={16} height={16} />,
                            run: () => setFocus(!focus),
                            restoreFocus: true
                        },
                        {
                            label: refreshLabel,
                            shortcut: shortcuts.refresh,
                            icon: <RefreshCw size={16} aria-hidden="true" />,
                            run: refresh,
                            restoreFocus: true
                        },
                        {
                            label: 'Browse branch history',
                            icon: <GitBranch size={16} aria-hidden="true" />,
                            run: () => {
                                setHistoryError('')
                                setHistoryOpen(true)
                            }
                        },
                        {
                            label: 'Previous week',
                            shortcut: shortcuts.previous,
                            icon: <ChevronLeft size={16} />,
                            run: () => changeWeek(shiftWeek(week, -1)),
                            restoreFocus: true
                        },
                        {
                            label: 'Next week',
                            shortcut: shortcuts.next,
                            icon: <ChevronRight size={16} />,
                            run: () => changeWeek(shiftWeek(week, 1)),
                            restoreFocus: true
                        },
                        {
                            label: 'Open settings',
                            shortcut: shortcuts.settings,
                            icon: <Settings size={16} aria-hidden="true" />,
                            run: onSettings
                        },
                        ...(sourceProblems(state).length
                            ? [
                                  {
                                      label: 'Review activity sources',
                                      icon: <Layers size={16} aria-hidden="true" />,
                                      run: onSources
                                  }
                              ]
                            : [])
                    ]}
                    primaryLabel="Inspect"
                    onActivity={(activity) => {
                        setFocus(false)
                        if (activity.id === detached) dockActivity(activity.id)
                        void inspect(activity)
                        requestAnimationFrame(() => inspectorHeading.current?.focus())
                    }}
                    restoreEditorFocus={() => editor.current?.focus()}
                    secondaryLabel="Cite"
                    secondaryRestoreFocus
                    secondaryAction={(activity) => (canCite ? () => cite(activity) : undefined)}
                />
                <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
                    <DialogContent
                        title="Browse branch history"
                        description="Bring branch work into view. The activity list keeps the selected week."
                        className="ws-dialog"
                        onCloseAutoFocus={(event) => {
                            event.preventDefault()
                            historyButton.current?.focus()
                        }}
                    >
                        <ScrollArea className="ws-dialog-fields" label="Branch history filters" fade={16}>
                            <Combobox
                                label="Project"
                                placeholder="Choose a project"
                                emptyMessage="No projects found"
                                value={project === 'all' ? '' : project}
                                onValueChange={(value) => {
                                    setProject(value || 'all')
                                    setBranch('all')
                                }}
                                options={state.repositories
                                    .filter((repo) => !repo.removed)
                                    .map((repo) => ({ value: repo.id, label: repo.name, keywords: [repo.path] }))}
                            />
                            <Combobox
                                label="Branch"
                                placeholder="Choose a branch"
                                emptyMessage="No branches found. Refresh activity to update branches."
                                disabled={project === 'all'}
                                description={project === 'all' ? 'Choose a project first.' : undefined}
                                value={branch === 'all' ? '' : branch}
                                onValueChange={(value) => setBranch(value || 'all')}
                                options={(state.repositories.find((repo) => repo.id === project)?.branches ?? []).map(
                                    (name) => ({
                                        value: name,
                                        label: name
                                    })
                                )}
                            />
                            <SegmentedControl
                                label="Branch view"
                                fullWidth
                                value={historyMode}
                                onValueChange={setHistoryMode}
                                options={[
                                    { value: 'introduced', label: 'Introduced on branch' },
                                    { value: 'history', label: 'Full history' }
                                ]}
                            />
                            <TagInput
                                label="Authors"
                                placeholder="All authors"
                                value={authors}
                                onValueChange={setAuthors}
                                description="Add author names or emails. Press Enter or comma to add each author."
                            />
                            {historyError && (
                                <Alert tone="danger" title="Branch history could not be loaded">
                                    {historyError}
                                </Alert>
                            )}
                            <Button
                                loading={historyBusy}
                                disabled={project === 'all' || branch === 'all'}
                                onClick={browse}
                            >
                                Load branch history
                            </Button>
                        </ScrollArea>
                    </DialogContent>
                </Dialog>
            </main>
        </WorkspaceContextMenu>
    )
}
