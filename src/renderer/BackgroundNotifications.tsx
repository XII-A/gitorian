import { ImportResults } from './ImportResults'
import { useEffect, useRef, useState } from 'react'
import type { Command, Reply, State } from '../shared/model'
import { activitySources, importNotice, sourceProblems } from './background-work'
import { useToastStack } from './components/arc/toast-stack/toast-stack'
import { Dialog, DialogContent } from './components/arc/dialog/dialog'
import { ScrollArea } from './components/arc/scroll-area/scroll-area'

export function BackgroundNotifications({
    state,
    run,
    settingsOpen,
    onSources
}: {
    state: State
    run: (command: Command) => Promise<Reply | undefined>
    settingsOpen: boolean
    onSources: () => void
}) {
    const { toast, update, dismiss } = useToastStack()
    const callbacks = useRef({ run, onSources })
    callbacks.current = { run, onSources }
    const seenProblems = useRef(new Map<string, string>())
    const problemProfile = useRef(state.restoreId)
    const importToast = useRef('')
    const lastImport = useRef('')
    const importInSettings = useRef('')
    const [resultsOpen, setResultsOpen] = useState(false)
    useEffect(() => {
        const problems = sourceProblems(state)
        if (problemProfile.current !== state.restoreId) {
            seenProblems.current.clear()
            problemProfile.current = state.restoreId
        }
        const sources = activitySources(state)
        for (const key of seenProblems.current.keys()) {
            const status = sources.find(([source]) => source === key)?.[1]
            if (
                !status ||
                status.status === 'cancelled' ||
                (status.status === 'idle' && !status.windowEnd && !status.error)
            )
                seenProblems.current.delete(key)
        }
        if (!problems.length || settingsOpen) {
            dismiss('activity-problems')
            return
        }
        let fresh = false
        for (const [key, status] of problems) {
            if (!seenProblems.current.has(key) || seenProblems.current.get(key) !== (status.error ?? '')) fresh = true
            seenProblems.current.set(key, status.error ?? '')
        }
        const options = {
            type: 'warning' as const,
            title: `${problems.length} ${problems.length === 1 ? 'source needs' : 'sources need'} attention`,
            duration: Infinity,
            action: { label: 'Review', onClick: () => callbacks.current.onSources() }
        }
        if (fresh) toast({ id: 'activity-problems', ...options })
        else update('activity-problems', options)
    }, [state, settingsOpen, toast, update, dismiss])
    const job = state.repositoryImport
    useEffect(() => {
        if (!job) return
        const key = job.id ?? `legacy:${job.total}:${job.message ?? ''}`
        if (settingsOpen) {
            if (job.status === 'running') importInSettings.current = key
            if (importToast.current) {
                dismiss(importToast.current)
                importToast.current = ''
            }
            if (job.status !== 'running') {
                lastImport.current = key
                try {
                    localStorage.setItem('journal:last-import-notification', key)
                } catch {
                    /* Results remain in Settings. */
                }
            }
            return
        }
        if (job.status === 'running') {
            if (importInSettings.current !== key) return
            const options = {
                type: 'loading' as const,
                title: `Importing repositories: ${job.completed} of ${job.total}`,
                action: {
                    label: 'Stop import',
                    onClick: (id: string) => {
                        update(id, { title: 'Stopping repository import...', action: undefined })
                        void callbacks.current.run({ type: 'stopWork', source: 'repositories' })
                    }
                }
            }
            if (importToast.current) update(importToast.current, options)
            else importToast.current = toast({ id: `import:${key}`, ...options })
            return
        }
        if (lastImport.current === key) return
        let seen = false
        try {
            seen = localStorage.getItem('journal:last-import-notification') === key
        } catch {
            /* Notifications still work without browser storage. */
        }
        if (seen) return
        lastImport.current = key
        const notice = importNotice(job)
        if (!notice) return
        const options = {
            ...notice,
            action: job.skippedItems?.length ? { label: 'Review', onClick: () => setResultsOpen(true) } : undefined
        }
        if (importToast.current) {
            update(importToast.current, options)
            importToast.current = ''
        } else toast({ id: `import:${key}`, ...options })
        try {
            localStorage.setItem('journal:last-import-notification', key)
        } catch {
            /* Keep the result available in Settings. */
        }
    }, [job, settingsOpen, toast, update, dismiss])
    return (
        <Dialog open={resultsOpen} onOpenChange={setResultsOpen}>
            <DialogContent
                title="Skipped folders"
                className="import-details-dialog"
                backdrop="dim"
                aria-describedby={undefined}
            >
                <ScrollArea maxHeight="min(60vh, 420px)" label="Import results">
                    <ImportResults job={job} />
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}
