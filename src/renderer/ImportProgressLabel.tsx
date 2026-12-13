import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { State } from '../shared/model'
import { motionTokens } from './components/arc/motion-tokens'

function ProgressNumber({ value }: { value: number | string }) {
    const reduce = useReducedMotion()
    return (
        <span className="settings-progress-number">
            <span className="settings-sr-only">{value}</span>
            <AnimatePresence initial={false}>
                <motion.span
                    key={value}
                    aria-hidden="true"
                    initial={reduce ? false : { opacity: 0, y: '0.4em' }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0, y: '-0.4em' }}
                    transition={{ duration: reduce ? 0 : motionTokens.duration.fast, ease: motionTokens.ease.standard }}
                >
                    {value}
                </motion.span>
            </AnimatePresence>
        </span>
    )
}

export function ImportProgressLabel({
    compact,
    activeImport
}: {
    compact: boolean
    activeImport?: State['repositoryImport']
}) {
    return (
        <span aria-live="polite" aria-atomic="true">
            {activeImport ? (
                <>
                    Importing <ProgressNumber value={activeImport.completed} />/
                    <ProgressNumber value={activeImport.total || '…'} />
                </>
            ) : compact ? (
                'Add repositories'
            ) : (
                'Add repositories from folder'
            )}
        </span>
    )
}
