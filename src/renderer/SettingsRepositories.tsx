import { useId, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import {
    ChevronLeft,
    ChevronRight,
    Folder,
    FolderGit2,
    FolderSearch,
    GitBranch,
    RefreshCw,
    SearchX
} from 'lucide-react'
import { ProviderLogo } from './ProviderIdentity'
import { projectOptions } from './project-options'
import type { Repository, State } from '../shared/model'
import type { RepositoryPatch } from './settings-model'
import { transitionSettingsPage } from './settings-motion'
import { providerRemote } from '../shared/provider-accounts'
import { Button } from './components/arc/button/button'
import { DatePicker } from './components/arc/date-picker/date-picker'
import { EmptyState } from './components/arc/empty-state/empty-state'
import { SearchField } from './components/arc/search-field/search-field'
import { Select } from './components/arc/select/select'
import { Switch } from './components/arc/switch/switch'
import { TagInput } from './components/arc/tag-input/tag-input'
import { dateKey, dateValue } from './workspace-model'

interface RepositoryActions {
    busy: string
    edit: (saved: Repository, patch: RepositoryPatch) => void
    locate: (repository: Repository) => Promise<void>
    fetchHistory: (repository: Repository) => Promise<void>
    assign: (repository: Repository, account: string) => Promise<void>
}

interface RowProps extends RepositoryActions {
    repository: Repository
    saved: Repository
    accounts: State['accounts']
    remotes: string[]
}

function RepositoryIdentity({ repository, saved, label }: Pick<RowProps, 'repository' | 'saved'> & { label: string }) {
    const remote = providerRemote(repository.remote)
    const pending = saved.removed !== repository.removed
    const missing = !repository.removed && !repository.available
    const parent = remote?.path.split('/').slice(0, -1).join('/') || repository.path.split(/[\\/]/).at(-2)
    return (
        <>
            <span className="settings-repository-icon" aria-hidden="true">
                {missing ? (
                    <FolderSearch size={21} strokeWidth={1.65} />
                ) : remote ? (
                    <ProviderLogo provider={remote.provider} />
                ) : (
                    <FolderGit2 size={21} strokeWidth={1.65} />
                )}
            </span>
            <span className="settings-repository-copy">
                <bdi>{label}</bdi>
                <span className="settings-repository-meta">
                    {pending && <span>{repository.removed ? 'Stops when saved' : 'Resumes when saved'}</span>}
                    {missing && <span>Folder unavailable</span>}
                    {!missing && !pending && parent && (
                        <span>
                            <bdi>{parent}</bdi>
                        </span>
                    )}
                    {repository.base && (
                        <span>
                            <GitBranch size={13} aria-hidden="true" />
                            <bdi>{repository.base}</bdi>
                        </span>
                    )}
                </span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
        </>
    )
}

function RepositoryFields({
    repository,
    saved,
    accounts,
    remotes,
    busy,
    edit,
    locate,
    fetchHistory,
    assign
}: RowProps) {
    const id = useId()
    const provider = providerRemote(repository.remote)?.provider
    const remoteChanged = repository.remote !== saved.remote
    const branches = [...new Set([repository.base, ...repository.branches, ...saved.branches])].filter(Boolean)
    const earlier = repository.trackingStart < saved.trackingStart
    const historyHint =
        repository.removed || saved.removed
            ? 'Resume tracking to fetch activity.'
            : repository.trackingStart > saved.trackingStart
              ? 'Save settings before fetching from a later date.'
              : undefined
    const fetching = busy === `backfill:${repository.id}`
    const locating = busy === `locate:${repository.id}`
    return (
        <div className="settings-repository-fields">
            <div className="settings-group">
                <div className="settings-switch-row">
                    <div className="settings-copy">
                        <label id={id + '-label'} htmlFor={id}>
                            Track this repository
                        </label>
                        <p id={id + '-hint'}>Stopping keeps existing activity in your journal.</p>
                    </div>
                    <Switch
                        id={id}
                        aria-labelledby={id + '-label'}
                        aria-describedby={id + '-hint'}
                        checked={!repository.removed}
                        disabled={!!busy}
                        onCheckedChange={(checked) => edit(saved, { removed: !checked })}
                    />
                </div>
                <div className="settings-switch-row settings-location">
                    <div className="settings-copy">
                        <span>Local folder</span>
                        {repository.path && (
                            <span className="repository-path" dir="ltr">
                                {repository.path}
                            </span>
                        )}
                        {(!repository.available || saved.removed) && (
                            <p>Choosing a folder resumes tracking immediately.</p>
                        )}
                    </div>
                    <Button
                        variant="secondary"
                        size="sm"
                        disabled={!!busy && !locating}
                        loading={locating}
                        onClick={() => locate(repository)}
                    >
                        <Folder size={15} aria-hidden="true" /> Locate folder
                    </Button>
                </div>
            </div>
            <div className="settings-history">
                <div className="settings-history-controls">
                    <DatePicker
                        label="History starts"
                        value={dateValue(repository.trackingStart)}
                        disabled={fetching}
                        showToday
                        onChange={(date) => date && edit(saved, { trackingStart: dateKey(date) })}
                    />
                    <Button
                        variant="secondary"
                        loading={fetching}
                        disabled={(!!busy && !fetching) || !!historyHint}
                        onClick={() => fetchHistory(repository)}
                    >
                        <RefreshCw size={15} aria-hidden="true" />
                        {earlier ? 'Save date & fetch' : 'Fetch activity'}
                    </Button>
                </div>
                {historyHint && <p className="settings-hint">{historyHint}</p>}
            </div>
            <div className="settings-field-grid">
                <Select
                    label="Comparison base"
                    value={repository.base}
                    placeholder="Choose a branch"
                    options={branches.map((value) => ({ value, label: value }))}
                    onValueChange={(base) => edit(saved, { base })}
                />
                <Select
                    label="Remote"
                    value={repository.remote || '__local__'}
                    options={[
                        { value: '__local__', label: 'Local only' },
                        ...[...new Set([...remotes, repository.remote])]
                            .filter(Boolean)
                            .map((value) => ({ value, label: value }))
                    ]}
                    onValueChange={(remote) => edit(saved, { remote: remote === '__local__' ? '' : remote })}
                />
            </div>
            {provider && (
                <Select
                    label="Account"
                    disabled={!!busy || remoteChanged}
                    description={
                        remoteChanged
                            ? 'Save the new remote before choosing an account.'
                            : 'Account changes apply immediately.'
                    }
                    value={remoteChanged ? 'automatic' : (repository.accountId ?? 'automatic')}
                    onValueChange={(account) => assign(repository, account)}
                    options={[
                        { value: 'automatic', label: 'Automatic matching' },
                        ...accounts
                            .filter((a) => a.provider === provider)
                            .map((a) => ({
                                value: a.id,
                                label: `@${a.username}${a.status === 'disconnected' || a.status === 'reconnect' ? ' (reconnect)' : ''}`
                            }))
                    ]}
                />
            )}
            <TagInput
                label="Author emails"
                placeholder="Add an author email"
                value={repository.emails.filter(Boolean)}
                onValueChange={(emails) => edit(saved, { emails })}
                description="Press Enter or comma to add each email."
            />
        </div>
    )
}

export function SettingsRepositories({
    repositories,
    saved,
    accounts,
    remotes,
    importButton,
    importing,
    reviewSkipped,
    search,
    onSearch,
    selection,
    onSelect,
    viewport,
    ...actions
}: RepositoryActions & {
    repositories: Repository[]
    saved: Repository[]
    accounts: State['accounts']
    remotes: Record<string, string[]>
    importButton: ReactNode
    importing: boolean
    reviewSkipped?: ReactNode
    search: string
    onSearch: (search: string) => void
    selection?: string
    onSelect: (id?: string) => void
    viewport: RefObject<HTMLDivElement | null>
}) {
    const previous = useRef<string | undefined>(undefined)
    const scroll = useRef(0)
    const back = useRef<HTMLButtonElement>(null)
    const row = useRef<HTMLButtonElement>(null)
    const selected = repositories.find((repo) => repo.id === selection)
    const pointerNavigation = useRef(false)
    const navigate = (detail: number, id?: string) => {
        pointerNavigation.current = detail > 0
        onSelect(id)
    }
    useLayoutEffect(() => {
        if (selection) {
            viewport.current?.scrollTo({ top: 0 })
            back.current?.focus({ preventScroll: true })
        } else if (previous.current) {
            viewport.current?.scrollTo({ top: scroll.current })
            row.current?.focus({ preventScroll: true })
        }
        previous.current = selection
        if (!pointerNavigation.current) return
        pointerNavigation.current = false
        const panel = (selection ? back : row).current?.closest('[role="tabpanel"]')
        if (panel) return transitionSettingsPage(panel, !!selection)
    }, [selection, viewport])
    const byId = useMemo(() => new Map(saved.map((item) => [item.id, item])), [saved])
    const labels = useMemo(
        () => new Map(projectOptions(repositories, { includeStopped: true }).map((item) => [item.value, item.label])),
        [repositories]
    )
    if (selected) {
        const original = byId.get(selected.id) ?? selected
        return (
            <section className="settings-repository-detail" aria-label={selected.name}>
                <Button
                    variant="ghost"
                    size="sm"
                    ref={back}
                    className="settings-back"
                    aria-label="Back to repositories"
                    onClick={(event) => navigate(event.detail)}
                >
                    <ChevronLeft size={16} aria-hidden="true" />
                    Repositories
                </Button>
                <header className="settings-heading">
                    <h3>
                        <bdi>{labels.get(selected.id) ?? selected.name}</bdi>
                    </h3>
                </header>
                <RepositoryFields
                    key={selected.id}
                    repository={selected}
                    saved={original}
                    accounts={accounts}
                    remotes={remotes[selected.id] ?? []}
                    {...actions}
                />
            </section>
        )
    }
    // Keep rows in their saved group until the user commits the change.
    const grouped = saved.some((repo) => repo.removed)
    const renderRow = (repository: Repository) => (
        <li key={repository.id} data-repository-id={repository.id}>
            <button
                type="button"
                className="settings-repository-trigger"
                aria-describedby={repository.path ? 'settings-path-' + repository.id : undefined}
                ref={previous.current === repository.id ? row : undefined}
                onClick={(event) => {
                    scroll.current = viewport.current?.scrollTop ?? 0
                    navigate(event.detail, repository.id)
                }}
            >
                <RepositoryIdentity
                    repository={repository}
                    saved={byId.get(repository.id) ?? repository}
                    label={labels.get(repository.id) ?? repository.name}
                />
            </button>
            {repository.path && (
                <span id={'settings-path-' + repository.id} hidden>
                    {repository.path}
                </span>
            )}
        </li>
    )
    const query = search.trim().toLowerCase()
    const matching = repositories.filter((repository) =>
        `${repository.name} ${repository.path}`.toLowerCase().includes(query)
    )
    return (
        <>
            <header className="settings-heading settings-repositories-heading">
                <h3>Repositories</h3>
                {(!!repositories.length || importing) && importButton}
            </header>
            {repositories.length ? (
                <>
                    <div className="settings-repository-tools">
                        <SearchField
                            label="Search repositories"
                            hideLabel
                            placeholder="Search by name or path"
                            value={search}
                            onValueChange={onSearch}
                        />
                        {reviewSkipped}
                    </div>
                    {matching.length ? (
                        <div className="settings-repositories">
                            {[false, true].map((stopped) => {
                                const rows = matching.filter((repo) => (byId.get(repo.id) ?? repo).removed === stopped)
                                if (!rows.length) return null
                                const group = stopped ? 'Stopped' : 'Tracked'
                                return (
                                    <section key={group}>
                                        {grouped && <h4>{group}</h4>}
                                        <ul className="settings-group" aria-label={group}>
                                            {rows.map(renderRow)}
                                        </ul>
                                    </section>
                                )
                            })}
                        </div>
                    ) : (
                        <div role="status">
                            <EmptyState
                                className="settings-empty"
                                title="No matching repositories"
                                description="Try another name or folder path."
                                icon={<SearchX size={22} aria-hidden="true" />}
                            />
                        </div>
                    )}
                </>
            ) : importing ? (
                <EmptyState
                    className="settings-empty"
                    title="Adding repositories"
                    description="You can close Settings while the import finishes."
                    icon={<FolderGit2 size={24} strokeWidth={1.65} aria-hidden="true" />}
                />
            ) : (
                <>
                    <EmptyState
                        className="settings-empty"
                        title="Add your first repository"
                        description="Choose a Git repository or a folder of projects. Review the list before tracking starts."
                        icon={<FolderGit2 size={24} strokeWidth={1.65} aria-hidden="true" />}
                        action={importButton}
                    />
                    {reviewSkipped}
                </>
            )}
        </>
    )
}
