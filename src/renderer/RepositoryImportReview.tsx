import { useState } from 'react'
import { Folder, FolderSearch, SearchX } from 'lucide-react'
import { RepositoryScanStatus } from './RepositoryScanStatus'
import type { Reply, RepositoryImportProgress } from '../shared/model'
import { Button } from './components/arc/button/button'
import { Checkbox } from './components/arc/checkbox/checkbox'
import { EmptyState } from './components/arc/empty-state/empty-state'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'
import { SearchField } from './components/arc/search-field/search-field'

export function RepositoryImportReview({
    scan,
    progress,
    busy,
    chooseFolder,
    cancel,
    confirm
}: {
    scan?: Reply['repositoryScan']
    progress?: RepositoryImportProgress
    busy: boolean
    chooseFolder: () => Promise<void>
    cancel: () => void
    confirm: (paths: string[]) => Promise<void>
}) {
    const [query, setQuery] = useState('')
    const [selected, setSelected] = useState(
        () => new Set(scan?.repositories.filter((item) => item.status !== 'tracked').map((item) => item.path))
    )
    const reviewing = scan && progress?.stage !== 'selecting' && progress?.stage !== 'discovering'
    const hasCandidates = scan?.repositories.some((item) => item.status !== 'tracked')
    const search = query.trim().toLowerCase()
    const matching =
        scan?.repositories.filter((item) => `${item.name} ${item.relativePath}`.toLowerCase().includes(search)) ?? []
    const selectable = matching.filter((item) => item.status !== 'tracked')
    const checked = selectable.filter((item) => selected.has(item.path)).length
    const toggle = (paths: string[], enabled: boolean) => {
        setSelected((current) => {
            const next = new Set(current)
            for (const path of paths) {
                if (enabled) next.add(path)
                else next.delete(path)
            }
            return next
        })
    }

    return (
        <section className="repository-import-review" aria-label="Repository selection">
            <ScrollArea
                className="repository-import-scroll"
                viewportClassName="repository-import-viewport"
                label="Discovered repositories"
                fade={12}
            >
                {reviewing ? (
                    <>
                        <div className="repository-import-source">
                            <span className="settings-glyph">
                                <Folder size={18} aria-hidden="true" />
                            </span>
                            <div className="settings-copy">
                                <span>Source folder</span>
                                <span className="repository-path" dir="ltr">
                                    {scan.folder}
                                </span>
                            </div>
                            <Button variant="secondary" size="sm" disabled={busy} onClick={chooseFolder}>
                                Change folder
                            </Button>
                        </div>
                        {scan.repositories.length ? (
                            <>
                                <SearchField
                                    label="Search discovered repositories"
                                    hideLabel
                                    placeholder="Search repositories"
                                    value={query}
                                    onValueChange={setQuery}
                                />
                                {matching.length ? (
                                    <div className="settings-group repository-import-list">
                                        <div className="repository-import-all">
                                            {selectable.length > 0 && (
                                                <Checkbox
                                                    label={search ? 'Select matches' : 'Select all'}
                                                    checked={
                                                        checked === 0
                                                            ? false
                                                            : checked === selectable.length
                                                              ? true
                                                              : 'indeterminate'
                                                    }
                                                    disabled={busy || !selectable.length}
                                                    onCheckedChange={(value) =>
                                                        toggle(
                                                            selectable.map((item) => item.path),
                                                            value === true
                                                        )
                                                    }
                                                />
                                            )}
                                            <span role="status">
                                                {selectable.length
                                                    ? `${checked} of ${selectable.length} selected`
                                                    : search
                                                      ? 'All matches are already tracked'
                                                      : 'All repositories are already tracked'}
                                            </span>
                                        </div>
                                        <ul>
                                            {matching.map((item) => (
                                                <li key={item.path} className="repository-import-row">
                                                    <Checkbox
                                                        label={item.name}
                                                        description={
                                                            item.relativePath === item.name
                                                                ? undefined
                                                                : item.relativePath
                                                        }
                                                        descriptionClassName="repository-path"
                                                        checked={selected.has(item.path)}
                                                        disabled={busy || item.status === 'tracked'}
                                                        onCheckedChange={(value) => toggle([item.path], value === true)}
                                                    />
                                                    {item.status !== 'new' && (
                                                        <span className="settings-hint">
                                                            {item.status === 'tracked'
                                                                ? 'Already tracked'
                                                                : 'Resume tracking'}
                                                        </span>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ) : (
                                    <EmptyState
                                        title="No matching repositories"
                                        icon={<SearchX size={21} aria-hidden="true" />}
                                        description="Try another name or folder path."
                                    />
                                )}
                            </>
                        ) : (
                            <EmptyState
                                title="No Git repositories found"
                                icon={<FolderSearch size={22} aria-hidden="true" />}
                                description="Choose a different folder to scan."
                            />
                        )}
                    </>
                ) : (
                    <div className="repository-import-wait">
                        <RepositoryScanStatus
                            status="loading"
                            description={
                                progress?.stage === 'selecting'
                                    ? 'Waiting for folder selection…'
                                    : 'Scanning for repositories…'
                            }
                            detail={
                                progress?.stage === 'discovering'
                                    ? `${progress.found} found in ${progress.scanned} folders`
                                    : 'Choose a repository or a folder of projects.'
                            }
                        />
                    </div>
                )}
            </ScrollArea>
            <footer className="repository-import-footer">
                <Button variant="ghost" disabled={busy} onClick={cancel}>
                    {reviewing && !hasCandidates ? 'Done' : 'Cancel'}
                </Button>
                {reviewing && hasCandidates && (
                    <Button
                        animateContent={false}
                        loading={busy}
                        disabled={!selected.size}
                        onClick={() => confirm([...selected])}
                    >
                        {selected.size
                            ? `Import ${selected.size} ${selected.size === 1 ? 'repository' : 'repositories'}`
                            : 'Import repositories'}
                    </Button>
                )}
            </footer>
        </section>
    )
}
