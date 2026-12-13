import { ProviderConnections } from './ProviderConnections'
import { SettingsPreferences } from './SettingsPreferences'
import { SettingsRepositories } from './SettingsRepositories'
import { RepositoryImportReview } from './RepositoryImportReview'
import { useToastStack, type ToastOptions } from './components/arc/toast-stack/toast-stack'
import { useFocusScopeBranch } from '@radix-ui/react-focus-scope'
import { ImportResults } from './ImportResults'
import { importNotice } from './background-work'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { plainText } from '../shared/notion-format'
import type { Command, Reply, Repository, RepositoryImportProgress, State } from '../shared/model'
import { Tabs, TabsList, TabsTrigger, TabsContent } from './components/arc/tabs/tabs'
import { Dialog, DialogContent } from './components/arc/dialog/dialog'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { motionTokens } from './components/arc/motion-tokens'
import { Button } from './components/arc/button/button'
import { Tooltip } from './components/arc/tooltip/tooltip'
import { ImportProgressLabel } from './ImportProgressLabel'
import {
    BookTemplate,
    Download,
    FolderGit2,
    FolderPlus,
    HardDrive,
    History,
    Plug,
    SlidersHorizontal,
    Upload
} from 'lucide-react'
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
    const [lastInterval, setLastInterval] = useState(state.settings.refreshMinutes || 10)
    const viewport = useRef<HTMLDivElement>(null)
    const [templateVisited, setTemplateVisited] = useState(false)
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
    const job = state.repositoryImport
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
            }),
        []
    )
    useLayoutEffect(() => {
        if (wasImporting.current === importFlow) return
        wasImporting.current = importFlow
        if (!importFlow) {
            importButton.current?.focus({ preventScroll: true })
            // A failed scan can remove the focused loading view before the focus scope settles.
            requestAnimationFrame(() => {
                const trigger = importButton.current
                if (trigger && document.activeElement === trigger.closest('[role="dialog"]'))
                    trigger.focus({ preventScroll: true })
            })
        }
        if (keyboard.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        // Animate the persistent body once, even if discovery finishes mid-transition.
        const pages = settingsPage.current
        if (!pages) return
        const direction = (importFlow ? 1 : -1) * (pages.matches(':dir(rtl)') ? -1 : 1)
        const transition = pages.animate(
            [
                { opacity: 0, transform: `translateX(${direction * 12}px)` },
                { opacity: 1, transform: 'translateX(0)' }
            ],
            {
                duration: motionTokens.duration.exit * 1000,
                easing: `cubic-bezier(${motionTokens.ease.standard.join(',')})`
            }
        )
        return () => transition.cancel()
    }, [importFlow])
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
    const activeImport = state.repositoryImport?.status === 'running' ? state.repositoryImport : undefined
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
    const skipped = job?.skippedItems?.length ?? 0
    const reviewSkipped = skipped ? (
        <Button variant="ghost" size="sm" onClick={showSkipped}>
            <History size={15} aria-hidden="true" />
            {skipped === 1 ? 'Review 1 skipped folder' : `Review ${skipped} skipped folders`}
        </Button>
    ) : null
    const addRepositories = (
        <Button
            variant={repositories.length ? 'secondary' : 'primary'}
            size={repositories.length ? 'sm' : 'md'}
            className="settings-import-button"
            ref={importButton}
            aria-disabled={!!activeImport || !!busy || undefined}
            aria-busy={!!activeImport || undefined}
            onClick={busy || activeImport ? undefined : chooseFolder}
        >
            <span className="settings-import-label">
                <FolderPlus size={16} aria-hidden="true" />
                <ImportProgressLabel compact={!!repositories.length} activeImport={activeImport} />
            </span>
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
                                <TabsList aria-label="Settings sections">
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
                                {templateVisited && (
                                    <TabsContent
                                        value="template"
                                        className="settings-content settings-page settings-template-page"
                                        forceMount
                                        hidden={section !== 'template'}
                                    >
                                        <header className="settings-heading">
                                            <h3>Entry template</h3>
                                            <p>
                                                Set the starting content for new entries. Existing entries stay
                                                unchanged.
                                            </p>
                                        </header>
                                        <div className="settings-template">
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
                                            <div className="settings-template-body" data-journal-drop-zone>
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
                                                />
                                            </div>
                                        </div>
                                    </TabsContent>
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
                                    await invoke({ type: 'importRepositories', scanId: repositoryScan.id, paths })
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
