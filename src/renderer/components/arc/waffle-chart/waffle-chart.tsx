'use client'

import { formatWaffleShare } from './waffle-format'
import { allocateWaffleCells } from './waffle-allocation'

import {
    useEffect,
    useImperativeHandle,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
    type KeyboardEvent,
    type PointerEvent,
    type Ref
} from 'react'
import { animate, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'
import { motionTokens } from '../motion-tokens'
import styles from './waffle-chart.module.css'

export interface WaffleCategory {
    /** Stable identity. Cells keep following their category when the data changes, so a new dataset flows instead of repainting. */
    key: string
    /** Name in the legend, the tooltip, and the data table. */
    label: string
    /** Raw amount. Shares are computed from the total; negatives count as zero. */
    value: number
    /** Any CSS color. Defaults to the first series for accentKey, the supporting series for the next three, then neutral steps. */
    color?: string
    shape?: 'square' | 'round' | 'framed'
}

/** A unit chart: every cell is one share of the whole, so parts of a total read as countable squares. */
export interface WaffleChartProps {
    /** Categories in fill order. The first fills from the bottom-left corner, column by column. */
    data: WaffleCategory[]
    /** What the whole is, such as "Electricity generation, 2023". Names the chart for assistive technology. */
    label: string
    /** Unit after each raw value in the tooltip and table, such as "TWh". */
    unit?: string
    singularUnit?: string
    formatValue?: (value: number, category: WaffleCategory) => string
    /** Grid rows. rows Ã columns cells make the whole; 10 Ã 10 means one cell per percent. */
    rows?: number
    columns?: number
    /** Reading order: columns rise from bottom-left; rows read from top-left. */
    fillOrder?: 'columns' | 'rows'
    /** Tighter spacing and a restrained name/value hierarchy in narrow cards. */
    compactLegend?: boolean
    /** The category painted in the accent. Pass null to keep every category neutral. Defaults to the first category. */
    accentKey?: string | null
    /** Controlled focused category. Others dim while one is focused. */
    activeKey?: string | null
    /** Controlled multi-selection. The focused cell still previews one category at a time. */
    activeKeys?: readonly string[]
    onToggleKey?: (key: string) => void
    defaultActiveKey?: string | null
    isSelectable?: (key: string) => boolean
    onActiveChange?: (key: string | null) => void
    /** Effective hover, keyboard or pinned category for linked views. */
    onPreviewChange?: (key: string | null) => void
    /** Category list with shares that roll to their new value. */
    legend?: boolean
    /** Show the formatted raw value beneath each legend percentage. */
    showValues?: boolean
    /** Decimal places for shares. */
    decimals?: number
    emptyLabel?: string
    ref?: Ref<HTMLElement>
    className?: string
}

interface Cell {
    id: number
    key: string | null
    slot: number
}
type Pointer = { key: string; slot: number } | null

const { spring } = motionTokens
const GAP = 3
/** accentKey takes the first series and the next three categories the supporting series. Anything past that falls back to neutral steps that alternate in lightness. */
const SHADES = [40, 20, 30, 14]
/** A second, colour-free channel: neutral categories cycle through square, round, and framed cells, so neighbours differ in shape as well as lightness. */
const SHAPES = ['square', 'round', 'framed'] as const
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

const subscribeNothing = () => () => {
    /* No external subscription is needed for this hydration snapshot. */
}
function useReducedMotionSafe() {
    const hydrated = useSyncExternalStore(
        subscribeNothing,
        () => true,
        () => false
    )
    return !!useReducedMotion() && hydrated
}

/**
 * Hands cells to categories while moving as few as possible: each category keeps the cells it already had,
 * surplus cells join the categories that grew, and every block takes its cells in their previous order so paths never cross.
 */
function reassign(previous: Cell[], data: WaffleCategory[], counts: number[]): Cell[] {
    const bySlot = [...previous].sort((a, b) => a.slot - b.slot)
    const kept = new Map<string, Cell[]>()
    const pool: Cell[] = []
    const want = new Map(data.map((item, index) => [item.key, counts[index]]))
    for (const cell of bySlot) {
        const list = cell.key !== null ? (kept.get(cell.key) ?? []) : []
        if (cell.key !== null && list.length < (want.get(cell.key) ?? 0)) {
            list.push(cell)
            kept.set(cell.key, list)
        } else pool.push(cell)
    }
    const next: Cell[] = []
    let slot = 0
    data.forEach((item, index) => {
        const own = kept.get(item.key) ?? []
        while (own.length < counts[index] && pool.length) own.push(pool.shift()!)
        own.sort((a, b) => a.slot - b.slot).forEach((cell) => next.push({ id: cell.id, key: item.key, slot: slot++ }))
    })
    pool.forEach((cell) => next.push({ id: cell.id, key: null, slot: slot++ }))
    return next.sort((a, b) => a.id - b.id)
}

/** A share that rolls to its new value on a spring and holds its width with tabular figures. */
function Rolling({ value, decimals, reduced }: { value: number; decimals: number; reduced: boolean }) {
    const shown = useMotionValue(value)
    const text = useTransform(shown, (current) => `${formatWaffleShare(current, decimals)}%`)
    useEffect(() => {
        if (reduced) {
            shown.jump(value)
            return
        }
        const controls = animate(shown, value, spring.smooth)
        return () => controls.stop()
    }, [reduced, shown, value])
    return <motion.span>{text}</motion.span>
}

export function WaffleChart({
    data,
    label,
    unit = '',
    singularUnit,
    formatValue,
    rows = 10,
    columns = 10,
    fillOrder = 'columns',
    compactLegend = false,
    accentKey,
    activeKey,
    activeKeys,
    onToggleKey,
    defaultActiveKey = null,
    onActiveChange,
    isSelectable,
    onPreviewChange,
    legend = true,
    showValues = false,
    decimals = 0,
    emptyLabel = 'No data',
    ref,
    className
}: WaffleChartProps) {
    const reduced = useReducedMotionSafe()
    const figure = useRef<HTMLElement>(null)
    const grid = useRef<HTMLDivElement>(null)
    const tip = useRef<HTMLDivElement>(null)
    useImperativeHandle(ref, () => figure.current!)
    const inView = useInView(figure, { once: true, amount: 0.35 })
    const count = Math.max(1, rows * columns)
    const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0)
    const empty = !data.length || total <= 0
    const accent = accentKey === undefined ? (data[0]?.key ?? null) : accentKey

    // Cells are persistent objects; each data change reassigns them so they travel instead of repainting.
    const signature = `${count}|${data.map((item) => `${item.key}:${item.value}`).join(',')}`
    const counts = useMemo(() => allocateWaffleCells(data, total, count), [signature]) // eslint-disable-line react-hooks/exhaustive-deps
    const [layout, setLayout] = useState(() => ({
        cells: reassign(
            Array.from({ length: count }, (_, id) => ({ id, key: null, slot: id })),
            data,
            counts
        ),
        moved: new Set<number>(),
        version: 0
    }))
    const [seen, setSeen] = useState(signature)
    if (seen !== signature) {
        setSeen(signature)
        const base = Array.from({ length: count }, (_, id) => layout.cells[id] ?? { id, key: null, slot: id })
        const next = reassign(base, data, counts)
        setLayout({
            cells: next,
            moved: new Set(
                next
                    .filter((cell) => base[cell.id].slot !== cell.slot || base[cell.id].key !== cell.key)
                    .map((cell) => cell.id)
            ),
            version: layout.version + 1
        })
    }
    const { cells, moved, version } = layout

    const [ownActive, setOwnActive] = useState<string | null>(defaultActiveKey)
    const pinned = activeKey !== undefined ? activeKey : ownActive
    const setPinned = (key: string | null) => {
        if (activeKey === undefined) setOwnActive(key)
        onActiveChange?.(key)
    }
    const toggle = (key: string | undefined) => {
        if (!key || (isSelectable && !isSelectable(key))) return
        if (activeKeys) onToggleKey?.(key)
        else setPinned(pinned === key ? null : key)
    }
    const [pointer, setPointer] = useState<Pointer>(null)
    const [preview, setPreview] = useState<string | null>(null)
    const focusKey = pointer?.key ?? preview ?? (activeKeys ? null : pinned)
    const active = focusKey && data.some((item) => item.key === focusKey) ? focusKey : null
    const isPinned = (key: string) => (activeKeys ? activeKeys.includes(key) : key === pinned)
    const highlighted = (key: string) => (active ? active === key : isPinned(key))
    const hasHighlight = !!active || data.some((item) => isPinned(item.key))

    useEffect(() => {
        onPreviewChange?.(active)
    }, [active, onPreviewChange])
    useEffect(() => () => onPreviewChange?.(null), [onPreviewChange])

    const [side, setSide] = useState(0)
    useLayoutEffect(() => {
        const node = grid.current
        if (!node) return
        const read = () => setSide(node.clientWidth)
        read()
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(read)
        observer.observe(node)
        return () => observer.disconnect()
    }, [])
    const size = side ? (side - GAP * (columns - 1)) / columns : 0
    const height = size ? size * rows + GAP * (rows - 1) : 0
    const rowFirst = fillOrder === 'rows'
    const place = (slot: number) => ({
        x: (rowFirst ? slot % columns : Math.floor(slot / rows)) * (size + GAP),
        y: (rowFirst ? Math.floor(slot / columns) : rows - 1 - (slot % rows)) * (size + GAP)
    })

    const colorOf = (key: string | null) => {
        if (key === null) return 'transparent'
        const index = data.findIndex((item) => item.key === key),
            item = data[index]
        if (!item) return 'transparent'
        if (item.color) return item.color
        if (key === accent) return 'var(--series-1)'
        const rank = data.filter((entry) => entry.key !== accent).findIndex((entry) => entry.key === key)
        return rank < 3
            ? `var(--series-${rank + 2})`
            : `color-mix(in oklab, var(--foreground) ${SHADES[(rank - 3) % SHADES.length]}%, var(--surface))`
    }

    const shapeOf = (key: string | null) => {
        const explicit = data.find((item) => item.key === key)?.shape
        if (explicit) return explicit
        if (key === null || key === accent) return 'square'
        const rank = data.filter((entry) => entry.key !== accent).findIndex((entry) => entry.key === key)
        return rank < 0 ? 'square' : SHAPES[rank % SHAPES.length]
    }

    // The tooltip glides between cells on its own spring and stays inside the figure.
    const tipX = useMotionValue(0),
        tipY = useMotionValue(0)
    const follow = { stiffness: 520, damping: 44, restDelta: 0.01 }
    const glideX = useSpring(tipX, follow),
        glideY = useSpring(tipY, follow)
    const wasShown = useRef(false)
    useLayoutEffect(() => {
        const bubble = tip.current,
            host = figure.current,
            board = grid.current
        if (!pointer || !bubble || !host || !board || !size) {
            wasShown.current = false
            return
        }
        const hostBox = host.getBoundingClientRect(),
            boardBox = board.getBoundingClientRect()
        const { x, y } = place(pointer.slot)
        const cx = boardBox.left - hostBox.left + x + size / 2,
            cy = boardBox.top - hostBox.top + y
        const tw = bubble.offsetWidth,
            th = bubble.offsetHeight
        let top = cy - th - 10
        if (top < 0) top = cy + size + 10
        const left = clamp(cx - tw / 2, 0, Math.max(0, hostBox.width - tw))
        tipX.set(left)
        tipY.set(clamp(top, 0, Math.max(0, hostBox.height - th)))
        if (!wasShown.current || reduced) {
            glideX.jump(tipX.get())
            glideY.jump(tipY.get())
        }
        wasShown.current = true
    })

    const slotAt = (clientX: number, clientY: number) => {
        const box = grid.current?.getBoundingClientRect()
        if (!box || !size) return null
        const col = clamp(Math.floor((clientX - box.left) / (size + GAP)), 0, columns - 1)
        const row = clamp(Math.floor((clientY - box.top) / (size + GAP)), 0, rows - 1)
        return rowFirst ? row * columns + col : col * rows + (rows - 1 - row)
    }
    const pointAt = (slot: number | null): Pointer => {
        if (slot === null) return null
        const cell = cells.find((item) => item.slot === slot)
        return cell?.key ? { key: cell.key, slot } : null
    }
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === 'mouse' || event.buttons) setPointer(pointAt(slotAt(event.clientX, event.clientY)))
    }
    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== 'mouse') event.currentTarget.setPointerCapture?.(event.pointerId)
        setPointer(pointAt(slotAt(event.clientX, event.clientY)))
    }

    // Arrows walk the grid cell by cell; Page keys jump between categories.
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (empty) return
        if ((event.key === 'Enter' || event.key === ' ') && (onActiveChange || onToggleKey)) {
            event.preventDefault()
            toggle((pointer ?? pointAt(0))?.key)
            return
        }
        if (event.key === 'Escape' && pointer) {
            event.preventDefault()
            setPointer(null)
            return
        }
        const filled = cells.filter((cell) => cell.key !== null).length
        const at = pointer?.slot ?? 0
        const col = rowFirst ? at % columns : Math.floor(at / rows),
            row = rowFirst ? Math.floor(at / columns) : at % rows
        const blocks = counts
            .map((size, index) => ({ start: counts.slice(0, index).reduce((sum, value) => sum + value, 0), size }))
            .filter((block) => block.size > 0)
        const block = Math.max(
            0,
            blocks.findIndex((item) => at >= item.start && at < item.start + item.size)
        )
        const moves: Record<string, () => number> = {
            ArrowUp: () => (rowFirst ? Math.max(0, row - 1) * columns + col : col * rows + Math.min(rows - 1, row + 1)),
            ArrowDown: () =>
                rowFirst ? Math.min(rows - 1, row + 1) * columns + col : col * rows + Math.max(0, row - 1),
            ArrowRight: () =>
                rowFirst ? row * columns + Math.min(columns - 1, col + 1) : Math.min(columns - 1, col + 1) * rows + row,
            ArrowLeft: () => (rowFirst ? row * columns + Math.max(0, col - 1) : Math.max(0, col - 1) * rows + row),
            PageDown: () => blocks[Math.min(blocks.length - 1, block + 1)].start,
            PageUp: () => (at > blocks[block].start ? blocks[block].start : blocks[Math.max(0, block - 1)].start),
            Home: () => 0,
            End: () => filled - 1
        }
        const move = moves[event.key]
        if (!move) return
        event.preventDefault()
        setPointer(pointAt(clamp(pointer ? move() : 0, 0, Math.max(0, filled - 1))))
    }

    const format = (value: number, item: WaffleCategory) =>
        `${formatValue ? formatValue(value, item) : grouped.format(value)}${unit ? ` ${value === 1 ? (singularUnit ?? unit) : unit}` : ''}`
    const share = (item: WaffleCategory) => (total > 0 ? (Math.max(0, item.value) / total) * 100 : 0)
    const reading = pointer ? (data.find((item) => item.key === pointer.key) ?? null) : null
    const announce = reading
        ? `${reading.label}, ${formatWaffleShare(share(reading), decimals)}%, ${format(reading.value, reading)}`
        : ''
    const summary = empty
        ? `${label}. ${emptyLabel}.`
        : `${label}. ${data.map((item) => `${item.label} ${formatWaffleShare(share(item), decimals)}%`).join(', ')}.`
    const shownX = reduced ? tipX : glideX,
        shownY = reduced ? tipY : glideY
    const settle = reduced ? { duration: 0 } : spring.morph

    return (
        <figure
            ref={figure}
            className={[styles.figure, className].filter(Boolean).join(' ')}
            aria-label={label}
            data-legend={legend || undefined}
            data-compact-legend={compactLegend || undefined}
        >
            <div className={styles.body}>
                <div className={styles.board}>
                    {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Focusable chart group provides documented cell reading keys. */}
                    <div
                        ref={grid}
                        className={styles.grid}
                        style={{
                            height: height || undefined,
                            aspectRatio: height ? undefined : `${columns} / ${rows}`
                        }}
                        data-active={hasHighlight || undefined}
                        role="group"
                        tabIndex={empty ? -1 : 0}
                        aria-roledescription="waffle chart"
                        aria-label={`${label}. ${count} cells. Use arrow keys to move between cells, Page Up and Page Down to jump between categories.`}
                        onClick={
                            onActiveChange || onToggleKey
                                ? (event) => toggle(pointAt(slotAt(event.clientX, event.clientY))?.key)
                                : undefined
                        }
                        onPointerMove={onPointerMove}
                        onPointerDown={onPointerDown}
                        onPointerUp={(event) => {
                            if (event.pointerType !== 'mouse') setPointer(null)
                        }}
                        onPointerCancel={() => setPointer(null)}
                        onPointerLeave={(event) => {
                            if (event.pointerType === 'mouse') setPointer(null)
                        }}
                        onKeyDown={onKeyDown}
                        onBlur={() => setPointer(null)}
                        onFocus={(event) => {
                            if (event.currentTarget.matches(':focus-visible') && !empty)
                                setPointer((current) => current ?? pointAt(0))
                        }}
                    >
                        {size > 0 &&
                            cells.map((cell) => {
                                const { x, y } = place(cell.slot)
                                const travel = moved.has(cell.id) && !reduced
                                const delay = reduced ? 0 : (cell.slot / count) * 0.32
                                const on = cell.key !== null && highlighted(cell.key)
                                const shown = inView || reduced
                                // A travelling cell dips while it flies, so the flow reads as cells lifting out of one block and landing in another.
                                const dip = travel ? [1, 0.62 + (version % 2) * 0.001, 1] : 1
                                return (
                                    <motion.span
                                        key={cell.id}
                                        className={styles.cell}
                                        aria-hidden="true"
                                        data-on={on || undefined}
                                        data-cursor={pointer?.slot === cell.slot || undefined}
                                        data-empty={cell.key === null || undefined}
                                        data-shape={shapeOf(cell.key)}
                                        style={
                                            {
                                                width: size,
                                                height: size,
                                                '--cell': colorOf(cell.key),
                                                '--delay': `${delay}s`
                                            } as CSSProperties
                                        }
                                        initial={reduced ? false : { x, y, scale: 0.4, opacity: 0 }}
                                        animate={
                                            shown
                                                ? { x, y, scale: dip, opacity: cell.key === null ? 0 : 1 }
                                                : { x, y, scale: 0.4, opacity: 0 }
                                        }
                                        transition={
                                            reduced
                                                ? { duration: 0 }
                                                : {
                                                      x: { ...settle, delay },
                                                      y: { ...settle, delay },
                                                      scale: travel
                                                          ? {
                                                                duration: 0.62,
                                                                times: [0, 0.42, 1],
                                                                ease: motionTokens.ease.inOut,
                                                                delay
                                                            }
                                                          : { ...spring.snappy, delay: delay * 0.6 },
                                                      opacity: {
                                                          duration: motionTokens.duration.standard,
                                                          ease: motionTokens.ease.standard,
                                                          delay: delay * 0.6
                                                      }
                                                  }
                                        }
                                    />
                                )
                            })}
                    </div>
                    {!empty && (
                        <motion.div
                            ref={tip}
                            className={styles.tooltip}
                            data-shown={pointer ? true : undefined}
                            style={{ x: shownX, y: shownY }}
                            aria-hidden="true"
                        >
                            <p className={styles.tipRow}>
                                <span
                                    className={styles.tipSwatch}
                                    data-shape={shapeOf(reading?.key ?? null)}
                                    style={{ '--cell': colorOf(reading?.key ?? null) } as CSSProperties}
                                />
                                <span className={styles.tipName}>{reading?.label ?? ''}</span>
                                <span className={styles.tipValue}>
                                    {reading ? `${formatWaffleShare(share(reading), decimals)}%` : ''}
                                </span>
                            </p>
                            <p className={styles.tipMeta}>{reading ? format(reading.value, reading) : ''}</p>
                        </motion.div>
                    )}
                    {empty && <p className={styles.message}>{emptyLabel}</p>}
                </div>
                {legend && !empty && (
                    <ul
                        className={styles.legend}
                        aria-label={`${label} categories`}
                        onPointerLeave={() => setPreview(null)}
                    >
                        {data.map((item) => (
                            <li key={item.key}>
                                <button
                                    type="button"
                                    className={styles.item}
                                    disabled={isSelectable && !isSelectable(item.key)}
                                    aria-pressed={isPinned(item.key)}
                                    data-on={highlighted(item.key) || undefined}
                                    data-dim={(hasHighlight && !highlighted(item.key)) || undefined}
                                    onClick={() => toggle(item.key)}
                                    onPointerEnter={(event) => {
                                        if (event.pointerType === 'mouse') setPreview(item.key)
                                    }}
                                    onFocus={(event) => {
                                        if (event.currentTarget.matches(':focus-visible')) setPreview(item.key)
                                    }}
                                    onBlur={() => setPreview(null)}
                                >
                                    <span
                                        className={styles.swatch}
                                        data-shape={shapeOf(item.key)}
                                        style={{ '--cell': colorOf(item.key) } as CSSProperties}
                                        aria-hidden="true"
                                    />
                                    <span className={styles.itemLabel} title={item.label}>
                                        {item.label}
                                    </span>
                                    <span className={styles.itemShare}>
                                        <Rolling value={share(item)} decimals={decimals} reduced={reduced} />
                                        {showValues && (
                                            <span className={styles.itemValue}>{format(item.value, item)}</span>
                                        )}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <p className={styles.srOnly} aria-live="polite" aria-atomic="true">
                {announce}
            </p>
            <p className={styles.srOnly}>{summary}</p>
            {!empty && (
                <div className={styles.srOnly}>
                    <table>
                        <caption>{label}</caption>
                        <thead>
                            <tr>
                                <th scope="col">Category</th>
                                <th scope="col">Value</th>
                                <th scope="col">Share</th>
                                <th scope="col">Cells</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.map((item, index) => (
                                <tr key={item.key}>
                                    <th scope="row">{item.label}</th>
                                    <td>{format(item.value, item)}</td>
                                    <td>
                                        {new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(
                                            share(item)
                                        )}
                                        %
                                    </td>
                                    <td>{counts[index]}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </figure>
    )
}

export default WaffleChart
