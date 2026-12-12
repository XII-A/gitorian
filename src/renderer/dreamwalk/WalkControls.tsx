import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/arc/button/button'
import { activityLabel } from '../activity-label'
import { formatDay } from '../workspace-model'
import type { DreamSession } from './Dreamwalk'
import { places, trainName } from './journey'
import { rooms } from './rooms'
import type { Walk, WalkView } from './walk'

interface Props {
    game: Walk
    view: WalkView
    session: DreamSession
    onWake: () => void
}

const controls = [
    ['Walk / run', 'WASD / Shift'],
    ['Look', 'Click, then move mouse'],
    ['Turn / tilt', '← → / Page Up, Down'],
    ['Interact / put back', 'E'],
    ['Read changes', 'F'],
    ['Turn page', 'Wheel / ↑ ↓'],
    ['Next record inside', 'A / D'],
    ['Open in workspace', 'O while reading'],
    ['Find unseen work', 'N'],
    ['Visit a day', '1 to 7'],
    ['View stars', 'C'],
    ['Sound', 'M'],
    ['Pause', 'Tab or Escape']
]

function Pause({ game, view, session, onWake }: Props) {
    const { journey } = session
    const resume = useRef<HTMLButtonElement>(null)
    const [help, setHelp] = useState(false)
    useEffect(() => {
        resume.current?.focus({ preventScroll: true })
    }, [])
    return (
        <section className="dream-pause" aria-label="Paused">
            <div className="dream-menu">
                <div>
                    <h2>{view.aboard ? trainName : places[view.day]}</h2>
                    <p>{journey.total ? `${view.count} of ${journey.total} records` : 'No activity this week'}</p>
                    <div className="dream-options">
                        <Button variant="ghost" ref={resume} onClick={(event) => game.resume(event.detail > 0)}>
                            Resume
                        </Button>
                        {!view.aboard && view.reading && journey.days[view.day].items[view.reading.slot] && (
                            <Button variant="ghost" onClick={game.openWorkspace}>
                                Open in workspace
                            </Button>
                        )}
                        {!view.aboard && view.found.length === journey.days.length && (
                            <Button variant="ghost" onClick={game.board}>
                                Board the night train
                            </Button>
                        )}
                        {view.count < journey.total && (
                            <Button variant="ghost" onClick={game.findNext}>
                                Find unseen work
                            </Button>
                        )}
                        {!!view.count && (
                            <Button variant="ghost" onClick={game.toggleSky}>
                                {view.star === undefined ? 'View stars' : 'Return to the room'}
                            </Button>
                        )}
                        <Button variant="ghost" aria-pressed={view.audio} onClick={game.toggleSound}>
                            {view.audio ? 'Mute sound' : 'Turn on sound'}
                        </Button>
                        <Button variant="ghost" aria-expanded={help} onClick={() => setHelp(!help)}>
                            {help ? 'Show places' : 'Controls'}
                        </Button>
                        <Button variant="ghost" onClick={onWake}>
                            Wake up
                        </Button>
                    </div>
                </div>
                {help ? (
                    <dl className="dream-guide">
                        {controls.map(([action, key]) => (
                            <div key={action}>
                                <dt>{action}</dt>
                                <dd>{key}</dd>
                            </div>
                        ))}
                    </dl>
                ) : (
                    <nav aria-label="Visit a day" className="dream-itinerary">
                        {journey.days.map(({ day, date, items }) => (
                            <Button
                                key={date}
                                animateContent={false}
                                variant="ghost"
                                aria-current={!view.aboard && day === view.day ? 'location' : undefined}
                                onClick={() => game.go(day)}
                            >
                                <span className="dream-stop" data-lit={view.found.includes(day)}>
                                    <span>
                                        {formatDay(date, { weekday: 'short' })} {date.slice(-2)}
                                    </span>
                                    {places[day]}
                                    <span aria-label={`${items.length} records`}>{items.length || '·'}</span>
                                    <span className="sr-only">{view.found.includes(day) ? 'Keepsake found' : ''}</span>
                                </span>
                            </Button>
                        ))}
                        <small>
                            {view.aboard
                                ? 'The windows remember your first choices.'
                                : view.found.length === journey.days.length
                                  ? 'The last train is waiting.'
                                  : 'Pick up a keepsake each day to catch the last train.'}
                        </small>
                    </nav>
                )}
            </div>
        </section>
    )
}

export function WalkControls(props: Props) {
    const {
        view,
        session: { journey, repositories }
    } = props
    const { day, target, reading, star } = view
    const here = journey.days[day]
    const item = view.aboard || view.slot === undefined ? undefined : here.items[view.slot]
    const title = item && activityLabel(item).title
    const range = target?.kind === 'object' ? here.objects[target.index] : undefined
    const name = view.aboard ? trainName : places[day]
    const passenger = view.aboard
        ? 'Take the return ticket'
        : view.found.length === journey.days.length
          ? 'Board the night train'
          : 'Speak to the passenger'
    const action =
        target?.kind === 'door'
            ? `Enter ${places[target.day].replace(/^The /, 'the ')}`
            : target?.kind === 'return'
              ? `Return to ${formatDay(journey.days[target.day].date, { weekday: 'long' })}`
              : target?.kind === 'visitor'
                ? passenger
                : rooms[day].action
    const date = view.aboard ? '00:00' : formatDay(here.date, { weekday: 'long', month: 'short', day: 'numeric' })
    const guide = reading
        ? [
              range && range.count > 1 ? `A / D   ${reading.slot - range.first + 1} of ${range.count}` : undefined,
              reading.pages > 1 ? `↑ ↓   ${reading.page + 1} / ${reading.pages}` : undefined,
              item ? (reading.reverse ? 'F   Message' : 'F   Changes') : undefined,
              'E   Put back'
          ]
        : undefined
    return (
        <>
            <div className="sr-only" id="dream-description" aria-live="polite">
                <span className="dream-location">
                    {name} · {date}
                </span>
                <span className="dream-progress">
                    {view.count} / {journey.total}
                </span>
                <span className="dream-record">{title}</span>
                {reading && <span className="dream-transcript">{reading.transcript}</span>}
            </div>
            <div
                key={name}
                className="dream-arrival"
                aria-hidden="true"
                data-hidden={view.paused || star !== undefined || !!reading || !!view.notice}
            >
                {name}
                <span>{date}</span>
            </div>
            {view.paused ? (
                <Pause {...props} />
            ) : (
                <div className="dream-captions">
                    {star !== undefined ? (
                        <div className="dream-caption dream-chart">
                            <span>
                                {date} · {item && repositories.get(item.repositoryId)?.name}
                            </span>
                            <strong dir="auto">{title}</strong>
                            <span>A / D Choose star · E Return · C Close</span>
                        </div>
                    ) : reading ? (
                        <div className="dream-caption dream-reading" aria-live="polite">
                            {guide?.map((key) => key && <span key={key}>{key}</span>)}
                        </div>
                    ) : (
                        <>
                            <span className="dream-dot" data-focus={!!target} aria-hidden="true" />
                            <div className="dream-caption">
                                {target && (
                                    <div className="dream-prompt">
                                        E {action}
                                        {range && range.count > 1 ? `   × ${range.count}` : ''}
                                    </div>
                                )}
                                {!view.started && (
                                    <div className="dream-intro">
                                        <span>Click for mouse look</span>
                                        <span>WASD to move</span>
                                        <span>M for sound</span>
                                        <span>Esc to pause</span>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            )}
            {view.notice && !view.paused && (
                <div className="dream-notice" role="status">
                    {view.notice}
                </div>
            )}
        </>
    )
}
