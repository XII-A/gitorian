import { memo } from 'react'

// All dimensions are in the notebook's coordinate system. The two receding axes
// share a 30° slope, with the spine parallel to the pencil.
const c = Math.cos(Math.PI / 6)
const at = (x: number, y: number, z: number) => `${(x - y) * c} ${(x + y) / 2 - z}`
const top = (x: number, y: number, z: number) => `matrix(${c} .5 ${-c} .5 ${at(x, y, z)})`
const front = (x: number, y: number, z: number) => `matrix(${c} .5 0 1 ${at(x, y, z)})`
const side = (x: number, y: number, z: number) => `matrix(${c} -.5 0 1 ${at(x, y, z)})`

// Project the same rounded edge at each height. This keeps the page lines
// continuous around the corner, right up to the straight sides of the stack.
function Stack({ x, cover = false }: { x: number; cover?: boolean }) {
    const w = cover ? 334 : 157
    const d = cover ? 216 : 206
    const height = cover ? 5 : 14
    const r = cover ? 12 : 8
    const left = `${r / 4} ${d - r / 4}`
    const right = `${w - r / 4} ${r / 4}`
    const edge = `Q${r / 2} ${d} ${r} ${d} H${w - r} Q${w} ${d} ${w} ${d - r} V${r} Q${w} ${r / 2} ${right}`
    const back = `Q${w - r / 2} 0 ${w - r} 0 H${r} Q0 0 0 ${r} V${d - r} Q0 ${d - r / 2} ${left}`
    return (
        <g transform={top(x, cover ? 0 : 5, cover ? 5 : 19)}>
            {/* Moving equally along both page axes projects straight down. */}
            <g transform={`translate(${height} ${height})`}>
                <path d={`M${left} ${edge} l-${height} -${height} L${r / 4 - height} ${d - r / 4 - height}Z`} />
            </g>
            {!cover &&
                [5, 10].map((depth) => (
                    <path
                        key={depth}
                        transform={`translate(${depth} ${depth})`}
                        className="journal-detail"
                        d={`M${left} ${edge}`}
                    />
                ))}
            <path className={cover ? undefined : 'journal-paper'} d={`M${left} ${edge} ${back}Z`} />
        </g>
    )
}

function Pencil() {
    // Both facets converge at (369, 201, 6). The lead starts 3/4 of the way along each facet.
    return (
        <g className="journal-pencil">
            <rect transform={side(377, 177, 12)} width="166" height="12" />
            <g transform={top(361, 11, 12)}>
                <rect width="16" height="166" className="journal-paper" />
                <path className="journal-highlight" d="M2 25h5v139H2Z" />
                <path className="journal-detail" d="M11 26v137M3 4h10" />
            </g>
            <rect transform={side(378, 36, 13)} width="13" height="13" rx="1" />
            <g transform={top(360, 23, 13)}>
                <rect width="18" height="13" rx="1" />
                <path className="journal-detail" d="M2 4h14M2 9h14" />
            </g>
            <g transform={`matrix(${c} .5 ${-c} .75 ${at(361, 177, 12)})`}>
                <path className="journal-paper" d="M0 0H16L8 24Z" />
                <path className="journal-highlight" d="M6 18h4L8 24Z" />
            </g>
            <g transform={`matrix(0 1 ${(-4 * c) / 3} ${1 / 3} ${at(377, 177, 12)})`}>
                <path d="M0 0H12L6 24Z" />
                <path className="journal-highlight" d="M4.5 18h3L6 24Z" />
            </g>
        </g>
    )
}

const rings = Array.from({ length: 10 }, (_, i) => 18 + i * 20)
const rules = Array.from({ length: 10 }, (_, i) => 45 + i * 15)
const stars = [
    [-139, 24, 10],
    [-117, 9, 4],
    [249, 54, 7],
    [293, 235, 10],
    [271, 252, 4]
]

export const WeekJournal = memo(function WeekJournal({ ink }: { ink: number }) {
    return (
        <svg className="week-journal" viewBox="-241 -51 626 380" aria-hidden="true">
            <g className="journal-book">
                <Stack x={0} cover />
                <Stack x={5} />
                <Stack x={172} />
                <g transform={top(5, 5, 19)}>
                    <g className="journal-detail">
                        <rect x="12" y="12" width="121" height="182" rx="5" strokeDasharray="1 5" />
                        {Array.from({ length: 7 }, (_, i) => (
                            <path key={i} pathLength="96" d={`M25 ${32 + i * 23}h96`} strokeDasharray=".65 11.25" />
                        ))}
                        <path d="M47 158h56M58 168h34" />
                    </g>
                    <circle cx="75" cy="96" r="42" className="journal-paper" stroke="none" />
                    <path fill="none" d="M61 65v59m0-8c0-22 32-8 32-39" strokeWidth="1.4" />
                    <circle cx="61" cy="65" r="6" />
                    <circle cx="61" cy="124" r="6" />
                    <circle cx="93" cy="77" r="6" />
                </g>
                <g transform={top(172, 5, 19)}>
                    <path d="M23 25h52M116 25h22" />
                    {rules.map((y, i) => (
                        <g key={y}>
                            <path className="journal-detail" d={`M23 ${y}h115`} />
                            {ink > i * 22 && (
                                <path d={`M24 ${y - 4}h${Math.min(22, ink - i * 22) * 4.8}`} strokeWidth="1.5" />
                            )}
                        </g>
                    ))}
                </g>
                <rect transform={top(53, 211, 14)} width="23" height="7" />
                <g transform={front(53, 218, 14)}>
                    <path d="M0 0h23v37l-11.5-8L0 37Z" />
                    <path className="journal-detail" d="M4 3v25M19 3v25" />
                </g>
                {rings.map((y) => (
                    <g key={y}>
                        <g transform={top(151, y, 19)}>
                            <circle r="4.75" />
                            <circle cx="32" r="4.75" />
                        </g>
                        <g transform={front(151, y, 19)} fill="none">
                            <path className="journal-wire-outline" d="M0 0C-3 -28 35 -28 32 0" />
                            <path strokeWidth="1.35" d="M0 0C-3 -28 35 -28 32 0" />
                        </g>
                    </g>
                ))}
            </g>
            <Pencil />
            {stars.map(([x, y, r]) => (
                <path
                    key={x}
                    className="journal-highlight"
                    transform={`translate(${x} ${y}) scale(${r})`}
                    d="M0 -1Q.08 -.08 1 0Q.08 .08 0 1Q-.08 .08 -1 0Q-.08 -.08 0 -1Z"
                />
            ))}
        </svg>
    )
})
