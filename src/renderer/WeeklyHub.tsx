import { shortcuts } from './journal-shortcuts'
import { JournalCommandPalette } from './JournalCommandPalette'
import { activityLink } from './workspace-model'
import { summarizeRepositoryActivity } from './repository-markers'
import { RepositoryActivity } from './RepositoryActivity'
import { AppUpdateButton, useReadyUpdate } from './AppUpdates'
import { ActivitySourcesButton } from './ActivitySourcesButton'
import { Alert } from './components/arc/alert/alert'
import { readableError, sourceProblems } from './background-work'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import {
    ArrowRight,
    BookOpen,
    Calendar,
    Check,
    ChevronLeft,
    ChevronRight,
    Download,
    GitCommitHorizontal,
    Layers,
    ListChecks,
    PencilLine,
    RefreshCw,
    Settings
} from 'lucide-react'
import {
    AnimatePresence,
    animate,
    motion,
    stagger,
    useMotionValue,
    useTransform,
    useIsPresent,
    usePresenceData
} from 'motion/react'
import type { Variants } from 'motion/react'
import { motionTokens } from './components/arc/motion-tokens'
import { Popover, PopoverContent, PopoverTrigger } from './components/arc/popover/popover'
import { GettingStarted, type SetupSection } from './GettingStarted'
import { OnboardingSetupLayout } from './OnboardingSetupLayout'
import type { useOnboarding } from './use-onboarding'
import { localDate, shiftWeek, weekOf } from '../shared/model'
import type { Activity, Command, JournalNode, Reply, State } from '../shared/model'
import { Button } from './components/arc/button/button'
import { AnimatedCounter } from './components/arc/animated-counter/animated-counter'
import { DateRangePicker } from './components/arc/date-range-picker/date-range-picker'
import { ProjectFilter, useProjectFilter } from './ProjectFilter'
import { ActivityFilterStrip } from './ActivityFilterStrip'
import { WeeklyLineMetric } from './ChangeStatistics'
import { ActivityChart } from './ActivityChart'
import { ActivityRow } from './ActivityRow'
import { ActivityHover } from './ActivityHover'
import { ActivityDayFilter, ActivityDayRows, useActivityDays } from './ActivityDays'
import { HubActivityDialog, type HubActivityDialogHandle } from './HubActivityDialog'
import { HeaderAtmosphere } from './HeaderAtmosphere'
import './hub.css'
import { WeekJournal } from './WeekJournal'
import { draftExcerpt, offsetDay, journalWeek, weekEntryAction } from './hub-model'
import { useActivityProjection } from './use-activity-projection'
import { Tooltip } from './components/arc/tooltip/tooltip'
import { EntryHistory } from './EntryHistory'
import { useActivityRefresh } from './use-activity-refresh'
import { emptyWeekStatus, useWeekHistory } from './use-week-history'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { Skeleton } from './components/arc/skeleton/skeleton'

const overviewReveal = (reduced: boolean, instant: boolean): Variants => ({
    hidden: { opacity: 0, transform: reduced || instant ? 'none' : 'translateY(8px)' },
    visible: {
        opacity: 1,
        transform: 'none',
        transition: {
            duration: instant ? 0 : reduced ? motionTokens.duration.fast : motionTokens.duration.standard,
            ease: [...motionTokens.ease.enter]
        }
    }
})

function SetupPanel({ children, reduced }: { children: ReactNode; reduced: boolean }) {
    const present = useIsPresent()
    // Presence data reaches an exiting child after the dismissing render removes its props.
    const instant = usePresenceData() === true
    return (
        <motion.div
            className="hub-onboarding-panel"
            inert={!present}
            aria-hidden={!present || undefined}
            initial={false}
            animate={{ opacity: 1, transform: 'none' }}
            exit={{ opacity: 0, transform: reduced || instant ? 'none' : 'translateY(-4px)' }}
            transition={{ duration: instant ? 0 : motionTokens.duration.instant, ease: [...motionTokens.ease.enter] }}
        >
            {children}
        </motion.div>
    )
}

const dockInset = 5

function HubFilterDock({
    types,
    scope,
    activeType,
    reduced
}: {
    types: ReactNode
    scope: ReactNode
    activeType: string
    reduced: boolean
}) {
    const sentinel = useRef<HTMLDivElement>(null)
    const dock = useRef<HTMLElement>(null)
    const typesRef = useRef<HTMLDivElement>(null)
    const scopeRef = useRef<HTMLDivElement>(null)
    const [stuck, setStuck] = useState(false)
    const progress = useMotionValue(0)
    const freeSpace = useMotionValue(0)
    const fullWidth = useMotionValue(0)
    const compactWidth = useMotionValue(0)
    const visualSpan = useMotionValue(0)
    const inlineInset = useMotionValue(dockInset)
    const glassWidth = useTransform(() => {
        const width = fullWidth.get()
        const contraction = progress.get() * Math.max(0, width - compactWidth.get())
        return freeSpace.get() > 0 ? width - contraction : width
    })
    const glassX = useTransform(() => {
        const targetX = Math.max(0, (visualSpan.get() - compactWidth.get()) / 2)
        const x = progress.get() * targetX
        return freeSpace.get() > 0 ? x : 0
    })
    const typesX = useTransform(() => progress.get() * inlineInset.get() + glassX.get())
    const scopeX = useTransform(() => typesX.get() + (1 - progress.get()) * freeSpace.get())
    const [highlight, setHighlight] = useState<{ x: number; y: number; width: number; height: number }>()

    useLayoutEffect(() => {
        const surface = dock.current
        const types = typesRef.current
        const scope = scopeRef.current
        const viewport = surface?.closest('.hub-scroll')?.firstElementChild
        if (!surface || !types || !scope || !(viewport instanceof HTMLElement)) return
        const timeline = surface.closest('.hub-timeline')
        let targetWidth = -1
        const measure = () => {
            const { left, width } = surface.getBoundingClientRect()
            // The SVG box includes padding. The path ends at the visible chevron tip.
            const tip = timeline?.querySelector('.activity-row-chevron path')
            const span = tip ? tip.getBoundingClientRect().right - left : width - 27
            visualSpan.set(Math.max(0, Math.min(width, span)))
            const gap = parseFloat(getComputedStyle(types.parentElement!).columnGap)
            const content = types.getBoundingClientRect().width + gap + scope.getBoundingClientRect().width
            // When the controls just fit, share the spare pixels between the two caps.
            const inset = content > width ? dockInset : Math.min(dockInset, (width - content) / 2)
            inlineInset.set(inset)
            surface.style.setProperty('--hub-overflow-padding', `${content > width ? 2 * dockInset : 0}px`)
            freeSpace.set(Math.max(0, width - content))
            fullWidth.set(width)
            const next = Math.min(width, content + 2 * dockInset)
            if (next !== targetWidth) {
                if (
                    targetWidth >= 0 &&
                    progress.get() > 0 &&
                    !reduced &&
                    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                )
                    animate(compactWidth, next, motionTokens.spring.smooth)
                else compactWidth.jump(next)
                targetWidth = next
            }
            const top = parseFloat(getComputedStyle(surface).top)
            viewport.style.setProperty('--hub-filter-height', `${surface.offsetHeight + dockInset + top}px`)
            const button = types.querySelector<HTMLElement>('[aria-pressed="true"]')
            if (button) {
                const x = button.offsetLeft,
                    y = button.offsetTop,
                    w = button.offsetWidth,
                    h = button.offsetHeight
                setHighlight((previous) =>
                    previous?.x === x && previous.y === y && previous.width === w && previous.height === h
                        ? previous
                        : { x, y, width: w, height: h }
                )
            }
        }
        measure()
        const resize = new ResizeObserver(measure)
        if (timeline) resize.observe(timeline)
        for (const element of [surface, types, scope, ...types.querySelectorAll('button')]) resize.observe(element)
        return () => {
            resize.disconnect()
            viewport.style.removeProperty('--hub-filter-height')
        }
    }, [activeType, freeSpace, fullWidth, compactWidth, inlineInset, progress, reduced, visualSpan])

    useLayoutEffect(() => {
        const marker = sentinel.current
        const surface = dock.current
        const viewport = marker?.closest('.hub-scroll')?.firstElementChild
        if (!marker || !surface || !viewport) return
        const inset = parseFloat(getComputedStyle(surface).top)
        let pinned = marker.getBoundingClientRect().top <= viewport.getBoundingClientRect().top + inset
        const sync = () => {
            setStuck(pinned)
            // Keep the horizontal layout still while the picker is open.
            if (surface.querySelector('[data-open]')) {
                progress.stop()
                return
            }
            const target = Number(pinned)
            if (reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches) progress.jump(target)
            else animate(progress, target, motionTokens.spring.smooth)
        }
        const update = (next: boolean) => {
            if (next === pinned) return
            pinned = next
            sync()
        }
        const observer = new IntersectionObserver(
            ([entry]) => update(entry.boundingClientRect.top <= (entry.rootBounds?.top ?? 0)),
            { root: viewport, rootMargin: `-${inset}px 0px 0px 0px`, threshold: [0, 1] }
        )
        // A jump can skip the entire intersection root. The sentinel is then outside on
        // both frames, so IntersectionObserver alone has no threshold crossing to report.
        let previousScroll = viewport.scrollTop
        const checkJump = () => {
            const current = viewport.scrollTop
            if (Math.abs(current - previousScroll) >= viewport.clientHeight - inset - 1)
                update(marker.getBoundingClientRect().top <= viewport.getBoundingClientRect().top + inset)
            previousScroll = current
        }
        sync()
        viewport.addEventListener('scroll', checkJump, { passive: true })
        const picker = new MutationObserver(sync)
        picker.observe(surface, { subtree: true, attributes: true, attributeFilter: ['data-open'] })
        observer.observe(marker)
        return () => {
            observer.disconnect()
            picker.disconnect()
            viewport.removeEventListener('scroll', checkJump)
            progress.stop()
        }
    }, [progress, reduced])

    return (
        <>
            <div ref={sentinel} className="hub-filter-sentinel" aria-hidden="true" />
            <header
                ref={dock}
                className="hub-filter-dock hub-filters"
                data-stuck={stuck || undefined}
                style={{ '--hub-dock-inset': `${dockInset}px` } as React.CSSProperties}
            >
                <motion.div className="hub-filter-glass" aria-hidden="true" style={{ width: glassWidth, x: glassX }} />
                <ActivityFilterStrip className="hub-filter-row" scrollbars="scrolling">
                    <motion.div
                        ref={typesRef}
                        className="hub-filter-group hub-filter-types"
                        role="group"
                        aria-label="Activity type"
                        style={{ x: typesX }}
                    >
                        {highlight && (
                            <motion.span
                                aria-hidden="true"
                                className="hub-filter-highlight"
                                initial={false}
                                animate={{
                                    x: highlight.x,
                                    y: highlight.y,
                                    width: highlight.width,
                                    height: highlight.height
                                }}
                                transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                            />
                        )}
                        {types}
                    </motion.div>
                    <motion.div
                        ref={scopeRef}
                        className="hub-filter-group hub-filter-scope"
                        role="group"
                        aria-label="Day and project"
                        style={{ x: scopeX }}
                    >
                        {scope}
                    </motion.div>
                </ActivityFilterStrip>
            </header>
        </>
    )
}

const dateValue = (value: string) => new Date(`${value}T12:00:00`)
const dateKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
    dateValue(date).toLocaleDateString('en-US', options)

function QuietWeek({
    entry,
    template,
    onOpen
}: {
    entry: ReturnType<typeof weekEntryAction>
    template: JournalNode
    onOpen: () => void
}) {
    const excerpt = useMemo(() => (entry.draft ? draftExcerpt(entry.draft, template) : ''), [entry.draft, template])
    const published = entry.published || !!entry.readerId
    let description = 'What did you learn, plan, or decide this week?'
    if (published) description = 'Your entry for this week is published.'
    else if (entry.draft) description = excerpt ? `“${excerpt}”` : 'Pick up where you left off.'
    return (
        <header className="hub-quiet">
            <label htmlFor="hub-quiet-entry" aria-hidden="true">
                <WeekJournal ink={published ? 120 : excerpt.length} />
            </label>
            <h1>{entry.draft || published ? 'Your weekly entry' : 'A quiet week in Git'}</h1>
            <p dir="auto">{description}</p>
            <div className="hub-hero-action">
                <Button id="hub-quiet-entry" aria-label={entry.label} onClick={onOpen} animateContent={false}>
                    {entry.label} <ArrowRight size={16} aria-hidden="true" />
                </Button>
            </div>
        </header>
    )
}

interface Props {
    commandsOpen: boolean
    setCommandsOpen: (open: boolean) => void
    initialWeek?: string
    state: State
    run: (command: Command) => Promise<Reply | undefined>
    error: string
    onWrite: (date: string) => void
    onSources: () => void
    onSettings: () => void
    onActivity: (activity: Activity, week?: string) => void
    onboarding: ReturnType<typeof useOnboarding>
    onSetup: (section: SetupSection) => void
    settingsOpen: boolean
}

export function WeeklyHub({
    commandsOpen,
    setCommandsOpen,
    state,
    run,
    error,
    onWrite,
    onSettings,
    onSources,
    onActivity,
    initialWeek,
    onboarding,
    onSetup,
    settingsOpen
}: Props) {
    const installUpdate = useReadyUpdate()
    const [entriesOpen, setEntriesOpen] = useState(false)
    const [setupOpen, setSetupOpen] = useState(false)
    const [reduced, setReduced] = useState(false)
    useEffect(() => {
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
        const sync = () => setReduced(preference.matches)
        sync()
        preference.addEventListener('change', sync)
        return () => preference.removeEventListener('change', sync)
    }, [])
    const [retainSetup, setRetainSetup] = useState(false)
    const hasShownSetup = useRef(false)
    const skipReveal = useRef(false)
    const showSetup = onboarding.visibility === 'active' || retainSetup
    useEffect(() => {
        if (onboarding.visibility === 'active') {
            hasShownSetup.current = true
            setRetainSetup(true)
        } else if (!settingsOpen) setRetainSetup(false)
    }, [onboarding.visibility, settingsOpen])
    const animateReveal = hasShownSetup.current && !skipReveal.current
    const setupTrigger = useRef<HTMLButtonElement>(null)
    const focusAfterDismiss = useRef(false)
    useLayoutEffect(() => {
        if (focusAfterDismiss.current && setupTrigger.current) {
            setupTrigger.current.focus()
            focusAfterDismiss.current = false
        }
    }, [onboarding.visibility])
    const openingSettings = useRef(false)
    const dismissSetup = (event: MouseEvent<HTMLButtonElement>) => {
        skipReveal.current = event.detail === 0
        setRetainSetup(false)
        focusAfterDismiss.current = true
        onboarding.dismiss()
        setSetupOpen(false)
    }
    const setup = (dismissible = false) => (
        <GettingStarted
            completed={onboarding.completed}
            onSettings={(section) => {
                openingSettings.current = true
                setSetupOpen(false)
                onSetup(section)
            }}
            onDismiss={dismissible ? dismissSetup : undefined}
        />
    )
    const currentWeek = weekOf(new Date(), state.settings)
    const [start, setStart] = useState(initialWeek || currentWeek)
    const history = useRef<{ openEntry: (id: string) => void }>(null)
    const entry = useMemo(() => weekEntryAction(state, start, currentWeek), [state, start, currentWeek])
    const openEntry = () => (entry.readerId ? history.current?.openEntry(entry.readerId) : onWrite(start))
    const end = offsetDay(start, 6)
    const dayFilter = useActivityDays(start)
    const projectFilter = useProjectFilter(state.repositories)
    const projects = projectFilter.ids
    const [tab, setTab] = useState<'all' | 'commit' | 'change-request'>('all')
    const detailDialog = useRef<HubActivityDialogHandle>(null)
    const overview = useRef<HTMLDivElement>(null)
    const { refresh, refreshLabel, refreshing: busy } = useActivityRefresh(run, start, end, state.settings.timezone)
    const loadingWeek = useWeekHistory(state, run, start)
    const repositories = state.repositories
    const projection = useActivityProjection(state, start, end)
    const items = projection.items
    const emptyWeek = !showSetup && onboarding.visibility && !items.length ? emptyWeekStatus(state, start) : undefined
    const quiet = emptyWeek === 'quiet' && !error
    const highlightRules = useRef<HTMLStyleElement>(null)
    const highlightRepository = useCallback((key: string | null) => {
        if (!highlightRules.current) return
        const escaped = key ? CSS.escape(key) : ''
        highlightRules.current.textContent = key
            ? `.hub-timeline .activity-row:not(:focus-visible):not([data-repository-id="${escaped}"]):not([data-repository-group="${escaped}"]) :is(.activity-row-content,.activity-row-node,.activity-row-chevron){opacity:.4}`
            : ''
    }, [])
    const repositorySummary = useMemo(() => summarizeRepositoryActivity(repositories, items), [repositories, items])
    const { commits, prs, days } = useMemo(() => {
        const commits: Activity[] = [],
            prs: Activity[] = [],
            days = new Set<string>()
        for (const item of items) {
            ;(item.kind === 'commit' ? commits : prs).push(item)
            days.add(localDate(new Date(item.date), state.settings.timezone))
        }
        return { commits, prs, days: [...days] }
    }, [items, state.settings.timezone])
    const repositoryCount = repositorySummary.entries.length
    const selection = useMemo(
        () => projection.select({ projects, day: dayFilter.day, kind: tab }),
        [projection, projects, dayFilter.day, tab]
    )
    const dayGroups = selection.groups
    const period = `${formatDate(start)} – ${formatDate(end, { month: 'short', day: 'numeric', year: 'numeric' })}`
    const row = (item: Activity, connected: boolean) => (
        <ActivityRow
            activity={item}
            repositoryMarker={repositorySummary.byId.get(item.repositoryId)}
            repositoryGroup={repositorySummary.byId.get(item.repositoryId)?.group}
            repositoryName={repositorySummary.byId.get(item.repositoryId)?.label ?? 'Repository'}
            connected={connected}
            className={`hub-activity hub-kind-${item.kind}`}
            key={item.id}
            onClick={() => detailDialog.current?.open(item)}
        />
    )
    const filters = (
        <HubFilterDock
            activeType={tab}
            reduced={reduced}
            types={(['all', 'commit', 'change-request'] as const).map((value) => (
                <Button
                    variant="ghost"
                    size="sm"
                    className="hub-filter-chip"
                    animateContent={false}
                    key={value}
                    aria-pressed={tab === value}
                    onClick={() => setTab(value)}
                >
                    {value === 'all' ? 'All activity' : value === 'commit' ? 'Commits' : 'Requests & reviews'}
                    <span className="activity-filter-count">
                        <AnimatedCounter variant="inline" value={selection.counts[value]} />
                    </span>
                </Button>
            ))}
            scope={
                <>
                    <ActivityDayFilter week={start} value={dayFilter.day} onValueChange={dayFilter.setDay} />
                    <ProjectFilter filter={projectFilter} align="end" />
                </>
            }
        />
    )
    const noMatches = (
        <div className="hub-empty">
            <GitCommitHorizontal size={26} aria-hidden="true" />
            <h3>No matching activity</h3>
            <p>Choose another activity filter to see your work.</p>
            <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                    setTab('all')
                    projectFilter.clear()
                    dayFilter.setDay('all')
                }}
            >
                Show all activity
            </Button>
        </div>
    )
    const chart = (
        <ActivityChart
            selectedDay={dayFilter.day}
            onDayChange={dayFilter.setDay}
            activities={items}
            week={start}
            timezone={state.settings.timezone}
            className="hub-chart"
        />
    )
    const stats = (
        <div className="hub-stats">
            <div>
                <strong>
                    <AnimatedCounter variant="inline" value={commits.length} />
                </strong>
                <span>{commits.length === 1 ? 'commit' : 'commits'}</span>
            </div>
            <div>
                <strong>
                    <AnimatedCounter variant="inline" value={prs.length} />
                </strong>
                <span>Requests & reviews</span>
            </div>
            <div>
                <strong>
                    <AnimatedCounter variant="inline" value={repositoryCount} />
                </strong>
                <span>{repositoryCount === 1 ? 'repository' : 'repositories'}</span>
            </div>
            <div>
                <strong>
                    <AnimatedCounter variant="inline" value={days.length} />
                </strong>
                <span>{days.length === 1 ? 'active day' : 'active days'}</span>
            </div>
        </div>
    )
    return (
        <ScrollArea
            className="hub-scroll"
            label="Weekly overview"
            viewportRef={overview}
            scrollbars="scrolling"
            fade={0}
        >
            <main className="weekly-hub hub-thread">
                <a className="hub-skip" href="#hub-content">
                    Skip to weekly overview
                </a>
                <HeaderAtmosphere surface="hub" />
                <nav className="hub-topbar" aria-label="Date range and journal controls">
                    <div className="hub-date-controls">
                        <DateRangePicker
                            label="Week"
                            weekStartsOn={state.settings.weekStart}
                            value={{ start: dateValue(start), end: dateValue(end) }}
                            fixedRangeDays={7}
                            normalizeStart={(date) => dateValue(journalWeek(dateKey(date), state.settings.weekStart))}
                            onChange={(range) => setStart(dateKey(range.start))}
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
                        <Tooltip content={refreshLabel} side="bottom">
                            <Button
                                className="hub-refresh"
                                variant="ghost"
                                size="sm"
                                loading={busy || loadingWeek}
                                onClick={() => void refresh()}
                                aria-label={refreshLabel}
                            >
                                <RefreshCw size={16} aria-hidden="true" />
                            </Button>
                        </Tooltip>
                    </div>
                    <div className="hub-utilities">
                        {onboarding.visibility === 'dismissed' && (
                            <Popover
                                open={setupOpen}
                                onOpenChange={(open) => {
                                    openingSettings.current = false
                                    setSetupOpen(open)
                                }}
                            >
                                <PopoverTrigger asChild>
                                    <Button ref={setupTrigger} variant="ghost" size="sm" className="hub-setup-trigger">
                                        <ListChecks size={17} aria-hidden="true" />
                                        Continue setup
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent
                                    align="end"
                                    className="hub-setup-popover"
                                    aria-label="Journal setup"
                                    onCloseAutoFocus={(event) => {
                                        if (openingSettings.current) event.preventDefault()
                                    }}
                                >
                                    <ScrollArea
                                        label="Journal setup checklist"
                                        maxHeight="min(var(--radix-popover-content-available-height), calc(100dvh - 24px))"
                                        scrollbars="always"
                                        fade={12}
                                    >
                                        {setup()}
                                    </ScrollArea>
                                </PopoverContent>
                            </Popover>
                        )}
                        <div className="hub-utility-icons">
                            <ActivitySourcesButton state={state} onClick={onSources} />
                            <AppUpdateButton />
                            <EntryHistory
                                ref={history}
                                open={entriesOpen}
                                setOpen={setEntriesOpen}
                                state={state}
                                run={run}
                                onWrite={(week) => onWrite(week || currentWeek)}
                            />
                            <Tooltip content="Open settings" side="bottom">
                                <Button variant="ghost" size="sm" onClick={onSettings} aria-label="Open settings">
                                    <Settings size={17} aria-hidden="true" />
                                </Button>
                            </Tooltip>
                        </div>
                    </div>
                </nav>
                <div className="hub-content" id="hub-content">
                    {error && (
                        <Alert tone="danger" title="Activity could not be refreshed">
                            <p>{readableError(error)}</p>
                            <Button
                                variant="secondary"
                                size="sm"
                                loading={busy || loadingWeek}
                                onClick={() => void refresh()}
                            >
                                {refreshLabel}
                            </Button>
                        </Alert>
                    )}
                    {!quiet && (
                        <header className="hub-hero">
                            <p className="hub-period">{period}</p>
                            <h1>Weekly overview</h1>
                            <p className="hub-hero-description">
                                Review your activity, then capture progress, decisions, and anything you want to follow
                                up on.
                            </p>
                            <div className="hub-hero-action">
                                <Button onClick={openEntry}>{entry.label} →</Button>
                            </div>
                        </header>
                    )}

                    <div className="hub-onboarding-stage">
                        <AnimatePresence initial={false} custom={skipReveal.current}>
                            {!onboarding.visibility ? (
                                <div key="loading">
                                    <Skeleton label="Loading journal setup" lines={3} />
                                </div>
                            ) : showSetup ? (
                                <SetupPanel key="setup" reduced={!!reduced}>
                                    <OnboardingSetupLayout>{setup(true)}</OnboardingSetupLayout>
                                </SetupPanel>
                            ) : emptyWeek ? (
                                <motion.div
                                    key="empty-week"
                                    className="hub-overview-panel"
                                    data-overview-region="empty"
                                    initial={animateReveal ? 'hidden' : false}
                                    animate="visible"
                                    variants={overviewReveal(reduced, !animateReveal)}
                                >
                                    {quiet ? (
                                        <QuietWeek
                                            entry={entry}
                                            template={state.settings.template}
                                            onOpen={openEntry}
                                        />
                                    ) : emptyWeek === 'unconnected' ? (
                                        <div className="hub-empty">
                                            <h2>No repositories connected</h2>
                                            <p>
                                                Connect a repository to gather your commits, requests and reviews here.
                                            </p>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => onSetup('repositories')}
                                            >
                                                Connect a repository
                                            </Button>
                                        </div>
                                    ) : error ? null : emptyWeek === 'loading' || busy ? (
                                        <Skeleton label="Loading activity for this week" lines={3} />
                                    ) : (
                                        <div className="hub-empty">
                                            <h2>Activity is incomplete for this week</h2>
                                            <Button variant="secondary" size="sm" onClick={onSources}>
                                                Review activity sources
                                            </Button>
                                        </div>
                                    )}
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="overview"
                                    className="hub-overview-panel"
                                    initial={animateReveal ? 'hidden' : false}
                                    animate="visible"
                                    variants={{
                                        visible: {
                                            transition: {
                                                delayChildren: stagger(
                                                    reduced || !animateReveal ? 0 : motionTokens.stagger.item,
                                                    {
                                                        startDelay: animateReveal ? motionTokens.duration.instant : 0
                                                    }
                                                )
                                            }
                                        }
                                    }}
                                >
                                    <motion.div
                                        className="hub-thread-summary"
                                        data-overview-region="stats"
                                        variants={overviewReveal(!!reduced, !animateReveal)}
                                    >
                                        <div className="hub-summary-content">
                                            {stats}
                                            {chart}
                                        </div>
                                    </motion.div>
                                    <motion.div
                                        data-overview-region="activity"
                                        variants={overviewReveal(!!reduced, !animateReveal)}
                                    >
                                        <div className="hub-thread-layout">
                                            <section id="hub-activity" className="hub-timeline">
                                                <style ref={highlightRules} />
                                                <div className="hub-section-heading">
                                                    <h2>Activity this week</h2>
                                                    <WeeklyLineMetric activities={commits} />
                                                </div>
                                                {filters}
                                                {dayGroups.length ? (
                                                    <ActivityHover>
                                                        {dayGroups.map(([day, dayItems]) => (
                                                            <section className="hub-day" key={day}>
                                                                <div className="hub-day-date">
                                                                    <strong>
                                                                        {formatDate(day, { weekday: 'long' })}
                                                                    </strong>
                                                                    <span>{formatDate(day)}</span>
                                                                </div>
                                                                <ActivityDayRows
                                                                    day={day}
                                                                    virtualize={items.length > 500}
                                                                    items={dayItems}
                                                                    focused={dayFilter.day !== 'all'}
                                                                    expanded={dayFilter.expanded.has(day)}
                                                                    onExpandedChange={(open) =>
                                                                        dayFilter.toggle(day, open)
                                                                    }
                                                                    renderRow={row}
                                                                />
                                                            </section>
                                                        ))}
                                                    </ActivityHover>
                                                ) : dayFilter.day !== 'all' ? (
                                                    <div className="hub-empty">
                                                        <h3>
                                                            No matching activity for{' '}
                                                            {formatDate(dayFilter.day, { weekday: 'long' })}
                                                        </h3>
                                                        <p>Choose another day or adjust the activity filters.</p>
                                                        <Button
                                                            variant="secondary"
                                                            size="sm"
                                                            onClick={() => dayFilter.setDay('all')}
                                                        >
                                                            Show all days
                                                        </Button>
                                                    </div>
                                                ) : (
                                                    noMatches
                                                )}
                                            </section>
                                            <aside>
                                                <RepositoryActivity
                                                    onHighlightChange={highlightRepository}
                                                    projects={projects}
                                                    onProjectToggle={projectFilter.toggle}
                                                    summary={repositorySummary}
                                                    hasRepositories={state.repositories.some((repo) => !repo.removed)}
                                                />
                                            </aside>
                                        </div>

                                        <footer className="hub-footer">
                                            <span>
                                                <Check size={13} aria-hidden="true" />
                                                {state.lastRefreshed
                                                    ? `Updated ${new Date(state.lastRefreshed).toLocaleTimeString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
                                                    : 'Your local journal'}
                                            </span>
                                        </footer>
                                    </motion.div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>
                <div className="hub-sr-only" role="status">
                    {emptyWeek ? '' : `${selection.items.length} activities from ${period}`}
                </div>
                <div className="hub-sr-only" role="status">
                    {onboarding.visibility === 'complete' && !showSetup ? 'Setup complete.' : ''}
                </div>
                <JournalCommandPalette
                    open={commandsOpen}
                    onOpenChange={setCommandsOpen}
                    activities={items}
                    repositories={repositories}
                    actions={[
                        {
                            label: entry.label,
                            icon: <PencilLine size={16} aria-hidden="true" />,
                            run: openEntry
                        },
                        {
                            label: 'Previous entries',
                            icon: <BookOpen size={16} aria-hidden="true" />,
                            run: () => setEntriesOpen(true)
                        },
                        {
                            label: refreshLabel,
                            shortcut: shortcuts.refresh,
                            icon: <RefreshCw size={16} aria-hidden="true" />,
                            run: refresh,
                            restoreFocus: true
                        },
                        {
                            label: 'Previous week',
                            shortcut: shortcuts.previous,
                            icon: <ChevronLeft size={16} aria-hidden="true" />,
                            run: () => setStart(shiftWeek(start, -1)),
                            restoreFocus: true
                        },
                        {
                            label: 'Next week',
                            shortcut: shortcuts.next,
                            icon: <ChevronRight size={16} aria-hidden="true" />,
                            run: () => setStart(shiftWeek(start, 1)),
                            restoreFocus: true
                        },
                        ...(start !== currentWeek
                            ? [
                                  {
                                      label: 'Go to this week',
                                      icon: <Calendar size={16} aria-hidden="true" />,
                                      run: () => setStart(currentWeek),
                                      restoreFocus: true
                                  }
                              ]
                            : []),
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
                            : []),
                        ...(installUpdate
                            ? [
                                  {
                                      label: 'Install update',
                                      icon: <Download size={16} aria-hidden="true" />,
                                      run: installUpdate
                                  }
                              ]
                            : [])
                    ]}
                    primaryLabel="Open details"
                    onActivity={(activity) => detailDialog.current?.open(activity)}
                    secondaryLabel="Open in browser"
                    secondaryAction={(activity) => {
                        const url = activityLink(activity, state)
                        return url ? () => void run({ type: 'open', url }) : undefined
                    }}
                />
                <HubActivityDialog
                    week={start}
                    ref={detailDialog}
                    overview={overview}
                    state={state}
                    onActivity={onActivity}
                />
            </main>
        </ScrollArea>
    )
}
