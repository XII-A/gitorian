import { AnimatePresence, motion, type Variants } from 'motion/react'
import { Check, FolderPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { State } from '../shared/model'
import { motionTokens } from './components/arc/motion-tokens'
import { useMotionPreference } from './components/arc/use-motion-preference'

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

const { duration, ease } = motionTokens
const roll = (direction: number) => `perspective(160px) translateY(${direction * 100}%) rotateX(${direction * -45}deg)`

// Both faces travel one line on the same curve. Returning to Add reverses the roll.
const labelRoll: Variants = {
    enter: (direction: number) => ({ opacity: 0, transform: roll(direction) }),
    center: { opacity: 1, transform: roll(0) },
    exit: (direction: number) => ({ opacity: 0, transform: roll(-direction) })
}
const labelFade: Variants = { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } }

export function ImportProgressLabel({
    action,
    activeImport,
    imported,
    keyboard
}: {
    action: string
    activeImport?: ImportJob
    imported?: number
    keyboard: boolean
}) {
    const reduce = useMotionPreference()
    const phase = activeImport ? 'progress' : imported ? 'success' : 'ready'
    const direction = phase === 'ready' ? -1 : 1
    const label = (
        <>
            {imported ? <Check size={16} aria-hidden="true" /> : <FolderPlus size={16} aria-hidden="true" />}
            {activeImport ? (
                <ImportCount key={activeImport.id} job={activeImport} animate={!reduce && !keyboard} />
            ) : imported ? (
                <span>{imported} imported</span>
            ) : (
                action
            )}
        </>
    )
    return (
        <span
            className="settings-import-label"
            data-action={action}
            aria-hidden={!activeImport}
            aria-live="polite"
            aria-atomic="true"
        >
            {keyboard ? (
                <span>{label}</span>
            ) : (
                <AnimatePresence initial={phase === 'success'} custom={direction}>
                    <motion.span
                        key={phase}
                        custom={direction}
                        variants={reduce ? labelFade : labelRoll}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: reduce ? duration.fast : duration.standard, ease: ease.inOut }}
                    >
                        {label}
                    </motion.span>
                </AnimatePresence>
            )}
        </span>
    )
}
