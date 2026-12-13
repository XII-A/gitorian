import { ProviderConnections } from './ProviderConnections'
import { SettingsPreferences } from './SettingsPreferences'
import { SettingsRepositories } from './SettingsRepositories'
import { RepositoryImportReview } from './RepositoryImportReview'
import { useToastStack, type ToastOptions } from './components/arc/toast-stack/toast-stack'
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope'
import { ImportResults } from './ImportResults'
import { importNotice } from './background-work'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { plainText } from '../shared/notion-format'
import type { Command, Reply, Repository, RepositoryImportProgress, State } from '../shared/model'
import { Tabs, TabsList, TabsTrigger, TabsContent } from './components/arc/tabs/tabs'
import { Dialog, DialogContent } from './components/arc/dialog/dialog'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { revealImport, revealSkippedAction, transitionSettingsPage } from './settings-motion'
import { Button } from './components/arc/button/button'
import { Tooltip } from './components/arc/tooltip/tooltip'
import { ImportProgressLabel } from './ImportProgressLabel'
import { BookTemplate, Download, FolderGit2, HardDrive, History, Plug, SlidersHorizontal, Upload } from 'lucide-react'
import { NotionSignIn } from './NotionSignIn'
import type { EditorHandle } from './Editor'
import { NotionLogoIcon } from '@phosphor-icons/react/dist/csr/NotionLogo'
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise'
import { ArrowClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowClockwise'
import { Editor } from './Editor'
import { repositoryPatch, settingsChanges, type RepositoryPatch } from './settings-model'
import './settings.css'

const sections = [
    { value: 'repositories', label: 'Repositories', icon: FolderGit2 },
    { value: 'connections', label: 'Connections', icon: Plug },
    { value: 'preferences', label: 'Preferences', icon: SlidersHorizontal },
    { value: 'template', label: 'Template', icon: BookTemplate },
    { value: 'backup', label: 'Backup', icon: HardDrive }
] as const

function settingsFailure(action: string, failure: unknown) {
    if (action === 'import')
        return {
            title: 'Couldn’t restore journal',
            description: String(failure).includes('512 MiB')
                ? 'Choose a backup smaller than 512 MiB.'
                : 'Choose a valid Gitorian backup and try again.'
        }
    if (action === 'export') return { title: 'Couldn’t save backup', description: 'Try a folder you can write to.' }
    if (action === 'repositories')
        return { title: 'Couldn’t scan folder', description: 'Check that you can open the folder and try again.' }
    if (action === 'importRepositories')
        return {
            title: 'Couldn’t import repositories',
            description: 'Check folder access and choose the folder again.'
        }
    if (action.startsWith('locate:'))
        return { title: 'Couldn’t locate repository', description: 'Choose a folder containing this Git repository.' }
    if (action.startsWith('backfill:'))
        return { title: 'Couldn’t fetch activity', description: 'Check the repository folder and try again.' }
    if (action === 'assign')
        return { title: 'Couldn’t assign account', description: 'Check account access in Connections.' }
    return { title: 'Couldn’t save all changes', description: 'Review your settings and try again.' }
}

interface SettingsProps {
    state: State
    connections: Reply['connections']
    remotes: Record<string, string[]>
    run: (command: Command) => Promise<Reply | undefined>
    close: () => void
    initialSection?: 'repositories' | 'connections'
}

// Alt+T and notification actions stay usable without dismissing the active modal.
function NotificationBranch({ reviewing }: { reviewing?: boolean }) {
    const stack = document.querySelector<HTMLElement>('.journal-notifications')
    useFocusScopeBranch(stack)
    // Keep the dialog centered. Move only a notification that would cover the footer controls.
    useLayoutEffect(() => {
        if (!stack || reviewing === undefined) return
        const footer = document.querySelector<HTMLElement>(reviewing ? '.repository-import-footer' : '.settings-footer')
        if (!footer) return
        const position = () => {
            const { height, left } = stack.getBoundingClientRect()
            const button = footer.querySelector('button:last-of-type')
            if (!height || !button) {
                stack.style.removeProperty('translate')
                return
            }
            const bounds = button.getBoundingClientRect()
            const inset = parseFloat(getComputedStyle(stack).bottom)
            const room = window.innerHeight - bounds.bottom - height
            // Use the space below the button first. Only taller notices need to clear the whole footer.
            if (bounds.right <= left || room >= inset) stack.style.removeProperty('translate')
            else if (room >= 12) stack.style.translate = `0 ${inset - room + 4}px`
            else stack.style.translate = `0 ${footer.getBoundingClientRect().top - window.innerHeight + inset - 4}px`
        }
        const observer = new ResizeObserver(position)
        observer.observe(stack)
        observer.observe(footer)
        window.addEventListener('resize', position)
        position()
        return () => {
            window.removeEventListener('resize', position)
            observer.disconnect()
            stack.style.removeProperty('translate')
        }
    }, [stack, reviewing])
    return null
}

function keepNotificationOpen(event: Event) {
    if (event.target instanceof Element && event.target.closest('.journal-notifications')) event.preventDefault()
}

export function Settings(props: SettingsProps) {
    // A restore replaces the entire journal, including any settings being edited.
    const [openedJournal] = useState(props.state.restoreId)
    return (
        <SettingsDialog
            key={props.state.restoreId ?? 'local'}
            {...props}
            restored={openedJournal !== props.state.restoreId}
        />
    )
}

function SettingsDialog({
    state,
    connections,
    remotes,
    run,
    close,
    restored,
    initialSection = 'repositories'
}: SettingsProps & { restored: boolean }) {
    const [settings, setSettings] = useState(state.settings)
    const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 600px)').matches)
    const [keyboardTabs, setKeyboardTabs] = useState(false)
    const [lastInterval, setLastInterval] = useState(state.settings.refreshMinutes || 10)
    const viewport = useRef<HTMLDivElement>(null)
    const [templateVisited, setTemplateVisited] = useState(false)
    // The panel can leave with the other tabs. Keep the editor, its history and image jobs alive.
    const [templateBody] = useState(() => {
        const body = document.createElement('div')
        body.className = 'settings-template-body'
        body.dataset.journalDropZone = ''
        return body
    })
    const attachTemplate = useCallback(
        (panel: HTMLDivElement | null) => {
            if (!panel) return
            panel.append(templateBody)
            return () => templateBody.remove()
        },
        [templateBody]
    )
    useEffect(() => {
        const query = window.matchMedia('(max-width: 600px)')
        const update = () => setCompact(query.matches)
        update()
        query.addEventListener('change', update)
        return () => query.removeEventListener('change', update)
    }, [])
    const [edits, setEdits] = useState<Record<string, RepositoryPatch>>({})
    const repositories = useMemo(
        () =>
            state.repositories.map((repository) =>
                edits[repository.id] ? { ...repository, ...edits[repository.id] } : repository
            ),
        [state.repositories, edits]
    )
    const { toast: notify, dismiss: dismissToast } = useToastStack()
    const toast = useCallback(
        (notice: ToastOptions) =>
            notify({
                id: 'settings-action',
                action: undefined,
                description: undefined,
                ...notice
            }),
        [notify]
    )
    const dismiss = useCallback(() => dismissToast('settings-action'), [dismissToast])
    useEffect(() => () => dismiss(), [dismiss])
    const [selection, setSelection] = useState<string>()
    const [resultsOpen, setResultsOpen] = useState(false)
    const resultTrigger = useRef<HTMLElement | null>(null)
    const showSkipped = useCallback(() => {
        resultTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        setResultsOpen(true)
    }, [])
    const [submission, setSubmission] = useState<{
        job: NonNullable<State['repositoryImport']>
        keyboard: boolean
        first: boolean
    }>()
    // The command can return before the refreshed workspace commits its new job.
    const job = submission && submission.job.id !== state.repositoryImport?.id ? submission.job : state.repositoryImport
    const [busy, setBusy] = useState('')
    const [section, setSection] = useState<string>(restored ? 'repositories' : initialSection)
    const [confirmClose, setConfirmClose] = useState(false)
    const [repositorySearch, setRepositorySearch] = useState('')
    const [discovery, setDiscovery] = useState<Extract<RepositoryImportProgress, { stage: 'discovering' }>>()
    const [repositoryScan, setRepositoryScan] = useState<Reply['repositoryScan']>()
    const scanning = useRef(false)
    const importButton = useRef<HTMLButtonElement>(null)
    const settingsPage = useRef<HTMLDivElement>(null)
    const keyboard = useRef(false)
    const importFlow = !!repositoryScan || !!discovery
    const wasImporting = useRef(false)
    const seenImport = useRef(job?.status === 'running' ? undefined : job?.id)
    const listVisible = section === 'repositories' && !selection && !confirmClose && !resultsOpen
    const incoming = useRef(new Set<string>())
    const localImport = !!submission && listVisible && !importFlow
    const complete = localImport && !!job?.completed && importNotice(job)?.type === 'success'
    const reviewButton = useRef<HTMLButtonElement>(null)
    const skipped = job?.skippedItems?.length ?? 0
    const showNewSkipped = localImport && !submission.keyboard && job?.status === 'done' && skipped > 0
    useLayoutEffect(() => {
        if (showNewSkipped && reviewButton.current) revealSkippedAction(reviewButton.current)
    }, [showNewSkipped])
    useEffect(() => {
        if (!submission || (localImport && job?.status === 'running')) return
        incoming.current.clear()
        if (!complete) {
            setSubmission(undefined)
            return
        }
        // Leave the result readable for a full second after the label rolls into place.
        const timeout = window.setTimeout(() => setSubmission(undefined), 1400)
        return () => window.clearTimeout(timeout)
    }, [submission, localImport, job?.status, complete])
    useLayoutEffect(() => {
        const list = viewport.current
        if (!localImport || submission.keyboard || !incoming.current.size || !list) return
        // Consume hidden matches too, so clearing a search never replays the import.
        const added = new Set<string>()
        for (const repository of state.repositories) {
            if (!repository.removed && repository.available && incoming.current.delete(repository.path))
                added.add(repository.id)
        }
        if (!added.size || settingsPage.current?.getAnimations().length) return
        const tools = list.querySelector('.settings-repository-tools')
        if (submission.first && added.size === state.repositories.length && tools && !reviewButton.current)
            revealImport(tools)
        const bounds = list.getBoundingClientRect()
        let index = 0
        for (const row of list.querySelectorAll<HTMLElement>('li[data-repository-id]')) {
            if (!row.dataset.repositoryId || !added.has(row.dataset.repositoryId)) continue
            const rect = row.getBoundingClientRect()
            if (rect.top >= bounds.bottom) break
            if (rect.bottom > bounds.top) revealImport(row, index++)
        }
    }, [localImport, submission, state.repositories])
    useEffect(() => {
        if (restored) toast({ type: 'success', title: 'Journal restored' })
    }, [restored, toast])
    useEffect(() => {
        if (!job?.id || job.status === 'running' || seenImport.current === job.id) return
        seenImport.current = job.id
        const notice = importNotice(job, listVisible)
        if (notice)
            toast({
                ...notice,
                action: job.skippedItems?.length ? { label: 'Review', onClick: showSkipped } : undefined
            })
    }, [job, listVisible, toast, showSkipped])
    useEffect(
        () =>
            window.journal.onRepositoryImportProgress?.((progress) => {
                if (scanning.current && progress.stage === 'discovering') setDiscovery(progress)
                if (progress.stage === 'settled' && job?.id === progress.id && job.status === 'running')
                    void run({ type: 'state' })
            }),
        [job?.id, job?.status, run]
    )
    useLayoutEffect(() => {
        if (wasImporting.current === importFlow) return
        wasImporting.current = importFlow
        if (!importFlow) importButton.current?.focus({ preventScroll: true })
        if (keyboard.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        // Animate the persistent body once, even if discovery finishes mid-transition.
        const pages = settingsPage.current
        if (pages) return transitionSettingsPage(pages, importFlow)
    }, [importFlow])
    useLayoutEffect(() => {
        const pages = settingsPage.current
        if (!repositoryScan || discovery || keyboard.current || !pages || pages.getAnimations().length) return
        // Fast scans already arrive with the page transition.
        const results = pages.querySelector('.repository-import-viewport')
        if (results) revealImport(results)
    }, [repositoryScan, discovery])
    const cancelImportReview = () => {
        if (busy === 'importRepositories') return
        if (scanning.current) {
            scanning.current = false
            void run({ type: 'stopWork', source: 'repositories' })
        }
        setDiscovery(undefined)
        setRepositoryScan(undefined)
    }
    const keepEditing = useRef<HTMLButtonElement>(null)
    const previousFocus = useRef<Element | null>(null)
    const templateEditor = useRef<EditorHandle>(null)
    const [templateImagesReady, setTemplateImagesReady] = useState(true)
    const [templateHistory, setTemplateHistory] = useState({ canUndo: false, canRedo: false })
    const templateWords = useMemo(
        () => plainText(settings.template).trim().split(/\s+/).filter(Boolean).length,
        [settings.template]
    )
    const changes = useMemo(() => settingsChanges(settings, repositories, state), [settings, repositories, state])
    const dirtySections = {
        repositories: changes.repositories.length > 0,
        preferences: changes.preferences,
        template: changes.template || !templateImagesReady,
        connections: false,
        backup: false
    }
    const dirty = changes.dirty || !templateImagesReady
    const selectSection = (next: string) => {
        if (next === 'template') setTemplateVisited(true)
        dismiss()
        setSelection(undefined)
        setSection(next)
        viewport.current?.scrollTo({ top: 0 })
    }
    const activeImport = job?.status === 'running' ? job : undefined
    const compactImport = !!repositories.length || !!activeImport
    const importAction = compactImport ? 'Add repositories' : 'Add repositories from folder'
    const requestClose = () => {
        if (importFlow) {
            cancelImportReview()
            return
        }
        if (busy || resultsOpen) return
        if (dirty) setConfirmClose(true)
        else close()
    }
    const invoke = async (command: Command) => {
        const result = await window.journal.invoke(command)
        await run({ type: 'state' })
        return result
    }
    const action = async (name: string, task: () => Promise<void>) => {
        setBusy(name)
        dismiss()
        try {
            await task()
        } catch (failure) {
            toast({ type: 'error', ...settingsFailure(name, failure) })
        } finally {
            setBusy('')
        }
    }
    const editRepository = (saved: Repository, patch: RepositoryPatch) => {
        dismiss()
        setEdits((current) => ({
            ...current,
            [saved.id]: repositoryPatch(saved, { ...saved, ...current[saved.id], ...patch })
        }))
    }
    const notionDestination = useCallback((destination: State['settings']['destination']) => {
        setSettings((current) => ({ ...current, destination }))
    }, [])
    useEffect(() => {
        notionDestination(state.settings.destination)
    }, [state.settings.destination, notionDestination])
    const save = () =>
        action('save', async () => {
            if (!templateImagesReady) {
                selectSection('template')
                toast({ type: 'error', title: 'Finish or dismiss template image imports before saving.' })
                return
            }
            if (!settings.timezone) {
                selectSection('preferences')
                toast({ type: 'error', title: 'Choose a timezone before saving.' })
                requestAnimationFrame(() => document.getElementById('journal-timezone')?.focus())
                return
            }
            const missingBase = changes.repositories.find((repository) => !repository.removed && !repository.base)
            if (missingBase) {
                selectSection('repositories')
                setSelection(missingBase.id)
                toast({ type: 'error', title: 'Choose a comparison base before saving.' })
                return
            }
            for (const repository of changes.repositories)
                await window.journal.invoke({ type: 'repository', repository })
            if (changes.template || changes.preferences) await invoke({ type: 'settings', settings })
            else await run({ type: 'state' })
            close()
        })
    const chooseFolder = () =>
        action('repositories', async () => {
            scanning.current = true
            try {
                const result = await window.journal.invoke({ type: 'addRepositories' })
                if (scanning.current && result.repositoryScan) {
                    setRepositoryScan(result.repositoryScan)
                    if (result.repositoryScan.incomplete)
                        toast({
                            type: 'warning',
                            title: 'Only part of this folder was scanned',
                            description: 'Choose a smaller folder to find the remaining repositories.'
                        })
                }
            } catch (failure) {
                if (scanning.current) throw failure
            } finally {
                scanning.current = false
                setDiscovery(undefined)
            }
        })
    const reviewSkipped = skipped ? (
        <Button ref={reviewButton} variant="ghost" size="sm" onClick={showSkipped}>
            <History size={15} aria-hidden="true" />
            {skipped === 1 ? 'Review 1 skipped folder' : `Review ${skipped} skipped folders`}
        </Button>
    ) : null
    const addRepositories = (
        <Button
            variant={compactImport ? 'secondary' : 'primary'}
            size={compactImport ? 'sm' : 'md'}
            animateContent={false}
            className="settings-import-button"
            ref={importButton}
            aria-label={activeImport ? undefined : importAction}
            aria-disabled={!!activeImport || !!busy || undefined}
            aria-busy={!!activeImport || undefined}
            onClick={busy || activeImport ? undefined : chooseFolder}
        >
            <ImportProgressLabel
                action={importAction}
                activeImport={activeImport}
                imported={complete ? job.completed : undefined}
                keyboard={!!submission?.keyboard}
            />
        </Button>
    )
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) requestClose()
            }}
        >
            <DialogContent
                className="settings"
                onInteractOutside={keepNotificationOpen}
                data-stacked={resultsOpen || confirmClose || undefined}
                onClickCapture={(event) => {
                    // Motion synthesizes pointer presses for keyboard activation.
                    keyboard.current = event.detail === 0
                }}
                backdrop="dim"
                title={importFlow ? 'Import repositories' : 'Workspace settings'}
                animateTitle={false}
                showCloseButton={busy !== 'importRepositories'}
                aria-describedby={undefined}
                onEscapeKeyDown={(event) => {
                    if (importFlow) {
                        event.preventDefault()
                        keyboard.current = true
                        cancelImportReview()
                        return
                    }
                    if (section !== 'repositories' || !selection) return
                    event.preventDefault()
                    setSelection(undefined)
                }}
                onOpenAutoFocus={() => {
                    previousFocus.current = document.activeElement
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    if (previousFocus.current instanceof HTMLElement && previousFocus.current.isConnected)
                        previousFocus.current.focus()
                    else
                        document
                            .querySelector<HTMLButtonElement>('.hub-setup-trigger, [aria-label="Open settings"]')
                            ?.focus()
                }}
            >
                <NotificationBranch reviewing={importFlow} />
                <div className="settings-pages" ref={settingsPage}>
                    <div className="settings-main" inert={importFlow}>
                        <Tabs
                            value={section}
                            instant={keyboardTabs}
                            onValueChange={selectSection}
                            orientation={compact ? 'horizontal' : 'vertical'}
                            className="settings-tabs"
                            dir={document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr'}
                        >
                            <ScrollArea
                                className="settings-navigation"
                                viewportClassName="settings-navigation-list"
                                orientation={compact ? 'horizontal' : 'vertical'}
                                fade={12}
                                label="Settings navigation"
                            >
                                <TabsList
                                    aria-label="Settings sections"
                                    onKeyDownCapture={() => setKeyboardTabs(true)}
                                    onPointerDownCapture={() => setKeyboardTabs(false)}
                                >
                                    {sections.map(({ value, label, icon: Icon }) => (
                                        <TabsTrigger
                                            key={value}
                                            value={value}
                                            className="settings-tab"
                                            aria-description={dirtySections[value] ? 'Unsaved changes' : undefined}
                                        >
                                            <span className="settings-tab-label">
                                                <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                                                {label}
                                                {dirtySections[value] && (
                                                    <span className="settings-unsaved-dot" aria-hidden="true" />
                                                )}
                                            </span>
                                        </TabsTrigger>
                                    ))}
                                </TabsList>
                            </ScrollArea>
                            <ScrollArea
                                className="settings-scroll"
                                inert={busy === 'save'}
                                viewportClassName="settings-viewport"
                                viewportRef={viewport}
                                label="Settings content"
                                fade={16}
                            >
                                <TabsContent value="repositories" className="settings-content settings-page">
                                    <SettingsRepositories
                                        repositories={repositories}
                                        saved={state.repositories}
                                        accounts={state.accounts}
                                        remotes={remotes}
                                        importButton={addRepositories}
                                        importing={!!activeImport}
                                        viewport={viewport}
                                        selection={selection}
                                        onSelect={(id) => {
                                            dismiss()
                                            setSelection(id)
                                        }}
                                        reviewSkipped={reviewSkipped}
                                        search={repositorySearch}
                                        onSearch={setRepositorySearch}
                                        busy={busy}
                                        edit={editRepository}
                                        locate={(repository) =>
                                            action(`locate:${repository.id}`, async () => {
                                                await invoke({ type: 'relocate', id: repository.id })
                                            })
                                        }
                                        fetchHistory={(repository) =>
                                            action(`backfill:${repository.id}`, async () => {
                                                await invoke({
                                                    type: 'backfill',
                                                    repositoryId: repository.id,
                                                    since: repository.trackingStart
                                                })
                                                toast({
                                                    type: 'info',
                                                    title: 'Fetching activity in the background'
                                                })
                                            })
                                        }
                                        assign={(repository, account) =>
                                            action('assign', async () => {
                                                const result = await invoke({
                                                    type: 'providerAssign',
                                                    repositoryId: repository.id,
                                                    automatic: account === 'automatic',
                                                    accountId: account === 'automatic' ? undefined : account
                                                })
                                                const matched = result.state.repositories.find(
                                                    (r) => r.id === repository.id
                                                )?.accountId
                                                toast({
                                                    type: matched ? 'success' : 'info',
                                                    title: matched
                                                        ? 'Account selected'
                                                        : 'Choose an account to refresh this repository.'
                                                })
                                            })
                                        }
                                    />
                                </TabsContent>
                                <TabsContent value="connections" className="settings-content">
                                    <ProviderConnections state={state} refresh={run} />
                                    <div className="settings-connections-divider" role="separator" />
                                    <section
                                        className="settings-section notion-provider"
                                        aria-label="Notion connection"
                                    >
                                        <div className="settings-section-heading settings-github-heading">
                                            <h3 className="settings-connection-title">
                                                <span className="settings-connection-logo settings-connection-logo--notion">
                                                    <NotionLogoIcon
                                                        size={24}
                                                        weight="fill"
                                                        aria-hidden="true"
                                                        focusable="false"
                                                    />
                                                </span>
                                                <span>Notion</span>
                                            </h3>
                                            <div className="settings-github-controls">
                                                <NotionSignIn
                                                    connected={connections.notion}
                                                    destination={settings.destination}
                                                    disabled={!!busy}
                                                    run={run}
                                                    onDestination={notionDestination}
                                                />
                                            </div>
                                        </div>
                                        {(connections.remote || connections.notion) &&
                                            !connections.protectedStorage && (
                                                <p className="settings-hint">
                                                    Credentials are kept for this session only.
                                                </p>
                                            )}
                                    </section>
                                </TabsContent>
                                <TabsContent value="preferences" className="settings-content settings-page">
                                    <SettingsPreferences
                                        settings={settings}
                                        savedTimezone={state.settings.timezone}
                                        lastInterval={lastInterval}
                                        change={(patch) => {
                                            if (patch.refreshMinutes) setLastInterval(patch.refreshMinutes)
                                            setSettings((current) => ({ ...current, ...patch }))
                                        }}
                                    />
                                </TabsContent>
                                <TabsContent
                                    value="template"
                                    className="settings-content settings-page settings-template-page"
                                >
                                    <header className="settings-heading">
                                        <h3>Entry template</h3>
                                        <p>
                                            Set the starting content for new entries. Existing entries stay unchanged.
                                        </p>
                                    </header>
                                    <div className="settings-template" ref={attachTemplate}>
                                        <header className="settings-template-header">
                                            <div className="settings-template-history">
                                                <Tooltip content="Undo">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        aria-label="Undo template edit"
                                                        disabled={!templateHistory.canUndo}
                                                        onClick={() => templateEditor.current?.undo()}
                                                    >
                                                        <ArrowCounterClockwiseIcon size={17} aria-hidden="true" />
                                                    </Button>
                                                </Tooltip>
                                                <Tooltip content="Redo">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        aria-label="Redo template edit"
                                                        disabled={!templateHistory.canRedo}
                                                        onClick={() => templateEditor.current?.redo()}
                                                    >
                                                        <ArrowClockwiseIcon size={17} aria-hidden="true" />
                                                    </Button>
                                                </Tooltip>
                                            </div>
                                            <span>
                                                {templateWords.toLocaleString()}{' '}
                                                {templateWords === 1 ? 'word' : 'words'}
                                            </span>
                                        </header>
                                    </div>
                                </TabsContent>
                                {templateVisited &&
                                    createPortal(
                                        <Editor
                                            restoreId={state.restoreId}
                                            onImagesReadyChange={setTemplateImagesReady}
                                            ref={templateEditor}
                                            onHistoryChange={setTemplateHistory}
                                            label="Entry template"
                                            value={settings.template}
                                            onChange={(template) =>
                                                setSettings((current) => ({ ...current, template }))
                                            }
                                        />,
                                        templateBody
                                    )}
                                <TabsContent value="backup" className="settings-content settings-page">
                                    <header className="settings-heading">
                                        <h3>Backup</h3>
                                    </header>
                                    <div className="settings-group">
                                        <div className="settings-backup-row">
                                            <Download size={20} strokeWidth={1.75} aria-hidden="true" />
                                            <div className="settings-copy">
                                                <h4>Export your journal</h4>
                                                <p>Create a JSON backup of your journal and saved settings.</p>
                                            </div>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                disabled={!!busy && busy !== 'export'}
                                                loading={busy === 'export'}
                                                onClick={() =>
                                                    action('export', async () => {
                                                        const result = await invoke({ type: 'export' })
                                                        if (result.message)
                                                            toast({ type: 'success', title: result.message })
                                                    })
                                                }
                                            >
                                                Export backup
                                            </Button>
                                        </div>
                                        <div className="settings-backup-row">
                                            <Upload size={20} strokeWidth={1.75} aria-hidden="true" />
                                            <div className="settings-copy">
                                                <h4>Restore your journal</h4>
                                                <p>
                                                    Replace this device’s journal and settings after confirmation.
                                                    Unsaved edits will be lost.
                                                </p>
                                            </div>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                disabled={!!busy && busy !== 'import'}
                                                loading={busy === 'import'}
                                                onClick={() =>
                                                    action('import', async () => {
                                                        await invoke({ type: 'import' })
                                                    })
                                                }
                                            >
                                                Import backup
                                            </Button>
                                        </div>
                                    </div>
                                    <p className="settings-backup-note">
                                        Backups exclude sign-in credentials and local Git files.
                                    </p>
                                </TabsContent>
                            </ScrollArea>
                        </Tabs>
                        <footer className="settings-footer">
                            <div className="settings-feedback" role="status">
                                {dirty ? 'Unsaved changes' : ''}
                                {complete && <span className="settings-sr-only">{job.completed} imported</span>}
                                {listVisible && skipped > 0 && (
                                    <span className="settings-sr-only">
                                        {skipped === 1 ? '1 folder skipped' : `${skipped} folders skipped`}
                                    </span>
                                )}
                            </div>
                            <Button
                                variant={dirty ? 'primary' : 'secondary'}
                                disabled={!!busy && busy !== 'save'}
                                loading={busy === 'save'}
                                onClick={dirty ? save : requestClose}
                            >
                                {dirty ? 'Save settings' : 'Done'}
                            </Button>
                        </footer>
                    </div>
                    {importFlow && (
                        <RepositoryImportReview
                            key={repositoryScan?.id}
                            scan={repositoryScan}
                            progress={discovery}
                            busy={busy === 'importRepositories'}
                            choosing={busy === 'repositories'}
                            chooseFolder={chooseFolder}
                            cancel={cancelImportReview}
                            confirm={(paths) =>
                                action('importRepositories', async () => {
                                    if (!repositoryScan) return
                                    const byKeyboard = keyboard.current
                                    const result = await invoke({
                                        type: 'importRepositories',
                                        scanId: repositoryScan.id,
                                        paths
                                    })
                                    const accepted = result.state.repositoryImport
                                    incoming.current = new Set(paths)
                                    if (accepted?.id)
                                        setSubmission({
                                            job: accepted,
                                            keyboard: byKeyboard,
                                            first: !repositories.length
                                        })
                                    setRepositoryScan(undefined)
                                })
                            }
                        />
                    )}
                </div>
            </DialogContent>
            <Dialog open={resultsOpen} onOpenChange={setResultsOpen}>
                <DialogContent
                    title="Skipped folders"
                    className="import-details-dialog"
                    onInteractOutside={keepNotificationOpen}
                    backdrop="dim"
                    aria-describedby={undefined}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        const trigger = resultTrigger.current
                        if (trigger?.isConnected) trigger.focus()
                        else (importButton.current ?? viewport.current)?.focus()
                    }}
                >
                    <NotificationBranch />
                    <ScrollArea maxHeight="min(50vh, 380px)" label="Skipped folders">
                        <ImportResults job={job} />
                    </ScrollArea>
                </DialogContent>
            </Dialog>
            <Dialog open={confirmClose} onOpenChange={setConfirmClose}>
                <DialogContent
                    role="alertdialog"
                    title="Discard unsaved changes?"
                    description="Your settings changes will be lost."
                    onOpenAutoFocus={(event) => {
                        event.preventDefault()
                        keepEditing.current?.focus()
                    }}
                >
                    <div className="settings-discard-actions">
                        <Button ref={keepEditing} variant="secondary" onClick={() => setConfirmClose(false)}>
                            Keep editing
                        </Button>
                        <Button variant="danger" onClick={close}>
                            Discard changes
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </Dialog>
    )
}
