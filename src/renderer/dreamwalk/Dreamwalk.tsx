import { useEffect, useRef, useState, type RefObject } from 'react'
import { MoonStar, Sunrise } from 'lucide-react'
import type { Activity } from '../../shared/model'
import { Button } from '../components/arc/button/button'
import { Dialog, DialogContent } from '../components/arc/dialog/dialog'
import { EmptyState } from '../components/arc/empty-state/empty-state'
import type { RepositorySummary } from '../repository-markers'
import type { Journey } from './journey'
import type { Walk, WalkView as State } from './walk'
import { WalkControls } from './WalkControls'
import './dreamwalk.css'

export interface DreamSession {
    journey: Journey
    repositories: RepositorySummary['byId']
    timezone: string
    restoreId?: string
    onOpen: (activity: Activity) => void
}

type WalkControl = RefObject<Walk | undefined>

export function Dreamwalk({
    session,
    onWake,
    trigger
}: {
    session?: DreamSession
    onWake: () => void
    trigger: RefObject<HTMLButtonElement | null>
}) {
    const control: WalkControl = useRef(undefined)
    const previousFocus = useRef<HTMLElement | null>(null)
    return (
        <Dialog
            open={!!session}
            onOpenChange={(open) => {
                if (!open) onWake()
            }}
        >
            <DialogContent
                className="dreamwalk"
                hideHeader
                backdrop="none"
                title="Dreamwalk"
                aria-describedby={undefined}
                onOpenAutoFocus={() => {
                    const active = document.activeElement
                    previousFocus.current = active instanceof HTMLElement && active !== document.body ? active : null
                }}
                onEscapeKeyDown={(event) => {
                    if (control.current) {
                        event.preventDefault()
                        control.current.escape()
                    }
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    const origin = previousFocus.current
                    previousFocus.current = null
                    const destination = origin?.isConnected ? origin : trigger.current
                    destination?.focus({ preventScroll: true })
                }}
            >
                {session && <WalkView session={session} control={control} onWake={onWake} />}
            </DialogContent>
        </Dialog>
    )
}

function WalkView({ session, control, onWake }: { session: DreamSession; control: WalkControl; onWake: () => void }) {
    const { journey, repositories } = session
    const canvas = useRef<HTMLCanvasElement>(null)
    const lastStop = useRef(journey.start)
    const seen = useRef(new Set<string>())
    const found = useRef(new Set<number>())
    const [view, setView] = useState<State>()
    const [status, setStatus] = useState<'loading' | Walk | 'error'>('loading')
    const [attempt, setAttempt] = useState(0)
    useEffect(() => {
        const element = canvas.current!
        const controller = new AbortController()
        const { signal } = controller
        function fail() {
            if (signal.aborted) return
            controller.abort()
            control.current = undefined
            setStatus('error')
        }
        async function enter() {
            const { walk } = await import('./walk')
            if (signal.aborted) return
            const game = await walk(element, signal, {
                journey,
                start: lastStop.current,
                seen: seen.current,
                repository: (id) => repositories.get(id)?.name ?? 'Repository',
                timezone: session.timezone,
                restoreId: session.restoreId,
                found: found.current,
                onView: (next) => {
                    if (next.star === undefined) lastStop.current = next.day
                    setView(next)
                },
                onOpen: session.onOpen,
                onError: fail
            })
            if (signal.aborted) return
            control.current = game
            setStatus(game)
        }
        void enter().catch(fail)
        return () => {
            controller.abort()
            control.current = undefined
        }
    }, [attempt, control, journey, repositories, session])

    const game = typeof status === 'object' ? status : undefined
    return (
        <>
            {status !== 'error' && (
                <canvas
                    key={attempt}
                    ref={canvas}
                    className="dream-view"
                    tabIndex={view?.paused ? -1 : 0}
                    aria-label="Dreamwalk. Click for mouse look. Use W A S D to move, E to interact, M for sound, N to find work, C for stars and Escape to pause."
                    aria-describedby="dream-description"
                />
            )}
            {status === 'loading' && (
                <div className="dream-message" role="status">
                    <MoonStar size={24} aria-hidden="true" /> Entering your week…
                </div>
            )}
            {status === 'error' && (
                <div className="dream-message" role="alert">
                    <EmptyState
                        icon={<MoonStar size={26} />}
                        iconVariant="plain"
                        title="The 3D view couldn’t open"
                        description="Try loading the scene again. You can still review all your activity in the hub."
                        action={
                            <Button
                                onClick={() => {
                                    setStatus('loading')
                                    setAttempt((n) => n + 1)
                                }}
                            >
                                Try again
                            </Button>
                        }
                    />
                </div>
            )}

            {game && view ? (
                <WalkControls game={game} view={view} session={session} onWake={onWake} />
            ) : (
                <Button className="dream-exit" variant="ghost" onClick={onWake}>
                    <Sunrise size={17} aria-hidden="true" />
                    Wake up
                </Button>
            )}
        </>
    )
}
