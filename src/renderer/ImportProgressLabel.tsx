import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, FolderPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { State } from '../shared/model'
import { motionTokens } from './components/arc/motion-tokens'

type ImportJob = NonNullable<State['repositoryImport']>

function ImportCount({ job, animate }: { job: ImportJob; animate: boolean }) {
    const [latest, setLatest] = useState(job.completed)
    useEffect(
        () =>
            window.journal.onRepositoryImportProgress?.((progress) => {
                if (progress.stage === 'processing' && progress.total === job.total)
                    setLatest((current) => Math.max(current, progress.completed))
            }),
        [job.total]
    )
    // The durable snapshot can trail progress events until the next refresh.
    const value = Math.max(job.completed, latest)
    return (
        <span>
            Importing{' '}
            <motion.span
                key={value}
                className="settings-progress-number"
                style={{ minWidth: `${String(job.total).length}ch` }}
                initial={animate ? { opacity: 0.5, transform: 'translateY(0.25em)' } : false}
                animate={{ opacity: 1, transform: 'translateY(0)' }}
                transition={{ duration: motionTokens.duration.instant, ease: motionTokens.ease.standard }}
            >
                {value}
            </motion.span>
            /{job.total || '…'}
        </span>
    )
}

export function ImportProgressLabel({
    compact,
    activeImport,
    complete,
    keyboard
}: {
    compact: boolean
    activeImport?: ImportJob
    complete: boolean
    keyboard: boolean
}) {
    const reduce = useReducedMotion()
    const Icon = complete ? Check : FolderPlus
    const hidden = reduce ? { opacity: 0 } : { opacity: 0, transform: 'scale(0.94)' }
    return (
        <span className="settings-import-label">
            <span className="settings-import-icon" aria-hidden="true">
                {keyboard ? (
                    <Icon size={16} />
                ) : (
                    <AnimatePresence initial={complete}>
                        <motion.span
                            key={complete ? 'complete' : 'folder'}
                            initial={hidden}
                            animate={{ opacity: 1, transform: 'scale(1)' }}
                            exit={hidden}
                            transition={{ duration: motionTokens.duration.fast, ease: motionTokens.ease.enter }}
                        >
                            <Icon size={16} />
                        </motion.span>
                    </AnimatePresence>
                )}
            </span>
            <span className="settings-import-copy" aria-live="polite" aria-atomic="true">
                <motion.span
                    aria-hidden={!!activeImport}
                    initial={false}
                    animate={{ opacity: activeImport ? 0 : 1 }}
                    transition={{ duration: activeImport || keyboard ? 0 : motionTokens.duration.instant }}
                >
                    {compact ? 'Add repositories' : 'Add repositories from folder'}
                </motion.span>
                {activeImport && (
                    <ImportCount key={activeImport.id} job={activeImport} animate={!reduce && !keyboard} />
                )}
            </span>
        </span>
    )
}
