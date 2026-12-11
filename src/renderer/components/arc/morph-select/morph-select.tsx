'use client'

import {
    createContext,
    useContext,
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore
} from 'react'
import { createPortal } from 'react-dom'
import type {
    CSSProperties,
    FocusEvent as ReactFocusEvent,
    KeyboardEvent as ReactKeyboardEvent,
    ReactNode
} from 'react'
import { AnimatePresence, animate, cancelFrame, frame, motion, useMotionValue, useReducedMotion } from 'motion/react'
import type { Transition, Variants } from 'motion/react'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { motionTokens } from '../motion-tokens'
import styles from './morph-select.module.css'
import { ScrollArea } from '../scroll-area/scroll-area'
import { Tooltip } from '../tooltip/tooltip'
import { optionRows, useOptionWindow } from '../use-option-window'

/** A clipped toolbar can reveal the final anchor without moving focus or scrolling its page. */
export const MorphSelectRevealContext = createContext<((anchor: HTMLElement) => void) | undefined>(undefined)

export interface MorphSelectOption {
    value: string
    label: string
    /** Compact text for the trigger. The list and type-ahead use the full label. */
    shortLabel?: string
    description?: string
    /** A 20px mark shown before the label, in the list and in the trigger. An avatar or a plain icon. */
    icon?: ReactNode
    /** Short trailing detail such as an offset or a count. Rendered with tabular numerals. */
    meta?: string
    /** Extra words that match this option when searching. */
    keywords?: string
    disabled?: boolean
}

/** A labelled run of options. */
export interface MorphSelectGroup {
    label: string
    options: MorphSelectOption[]
}

export type MorphSelectItem = MorphSelectOption | MorphSelectGroup

/** A hierarchical picker can reuse the morph surface while keeping tree keyboard semantics. */
export interface MorphSelectTreeContext {
    id: string
    query: string
    selected: string | null
    select: (value: string) => void
    close: () => void
}

/**
 * A select whose trigger is the list. Opening grows the trigger itself into the options surface, a highlight glides between options,
 * and the chosen option's label lifts out of the list and settles into the trigger while the trigger springs to its new width.
 * Supports groups, type-ahead, search for long lists, and the full listbox keyboard model.
 * Use it for compact property pickers and form fields with up to a few hundred options. Prefer a combobox when people mostly type free text.
 */
export interface MorphSelectProps {
    /** Visible label, also the accessible name of the trigger and the list. */
    label: string
    /** Keeps the label for assistive technology only. */
    hideLabel?: boolean
    items: MorphSelectItem[]
    value?: string | null
    /** Controlled multi-select. Each pick calls onValueChange with the toggled option and keeps search open. */
    selectedValues?: readonly string[]
    defaultValue?: string | null
    onValueChange?: (value: string, option: MorphSelectOption) => void
    placeholder?: string
    /** Shows a search field in place of the trigger when open. "auto" turns it on above eight options. */
    searchable?: boolean | 'auto'
    searchPlaceholder?: string
    /** Width of the open surface in px. It never gets narrower than the trigger. Defaults to 272. */
    panelWidth?: number
    /** Tallest the option list gets before it scrolls, in px. Defaults to 296. */
    maxListHeight?: number
    /** Which edge of the trigger stays put while the surface grows. */
    align?: 'start' | 'end'
    /** Adds a hidden input for native form submission. */
    name?: string
    disabled?: boolean
    className?: string
    /** Local toolbar variants keep the resting trigger consistent with activity chips. */
    variant?: 'surface' | 'ghost'
    size?: 'sm' | 'md'
    /** Replaces the flat options with an Arc TreeView. Give the tree this context's id. */
    renderTree?: (context: MorphSelectTreeContext) => ReactNode
    /** Full selected value for truncated toolbar labels. */
    title?: string
    /** Bounds long resting labels to the toolbar space, independent of the open panel width. */
    maxTriggerWidth?: number
    /** Emphasize an applied filter on a closed ghost trigger. */
    active?: boolean
    /** Let the morph escape a clipped toolbar while keeping its closed trigger in the normal tab order. */
    portal?: boolean
}

interface Section {
    key: string
    label?: string
    options: MorphSelectOption[]
}
interface Change {
    key: number
    value: string | null
    dir: number
    fly: { x: number; y: number } | null
}

const { blur } = motionTokens
type Bezier = [number, number, number, number]
const enter = [...motionTokens.ease.enter] as Bezier
const standard = [...motionTokens.ease.standard] as Bezier
/** Duration springs restated as stiffness and damping, so a retarget mid flight keeps the velocity it already has. */
const physical = (visualDuration: number, bounce: number): Transition => {
    const root = (2 * Math.PI) / (visualDuration * 1.2)
    return { type: 'spring', stiffness: root * root, damping: 2 * (1 - bounce) * root, mass: 1 }
}
const GROW = physical(0.4, 0.12),
    SHRINK = physical(0.34, 0),
    GLIDE = physical(0.28, 0.08),
    WIDTH = physical(0.42, 0.16)
/** Width that narrows never overshoots: dipping even half a pixel under the closed width ellipsizes the label and nudges the chevron. */
const NARROW = physical(0.42, 0)
/** The lifted label travels a touch faster than the surface folds, so the closing edge never catches it. */
const FLY = physical(0.3, 0.06)
const OPEN_RADIUS = 22
const TYPEAHEAD_RESET = 600,
    PAGE = 8

const subscribe = () => () => {
    /* Hydration has no external subscriptions. */
}
function useReducedFlag() {
    const hydrated = useSyncExternalStore(
        subscribe,
        () => true,
        () => false
    )
    return !!useReducedMotion() && hydrated
}

const isGroup = (item: MorphSelectItem): item is MorphSelectGroup => 'options' in item

/** Loose options between groups gather into unlabelled sections, so the list keeps the order it was given. */
function normalize(items: MorphSelectItem[]): Section[] {
    const out: Section[] = []
    items.forEach((item, index) => {
        if (isGroup(item)) {
            out.push({ key: `group-${index}`, label: item.label, options: item.options })
            return
        }
        const last = out[out.length - 1]
        if (last && !last.label) last.options.push(item)
        else out.push({ key: `loose-${index}`, options: [item] })
    })
    return out
}

function matches(option: MorphSelectOption, needle: string) {
    return `${option.label} ${option.meta ?? ''} ${option.keywords ?? ''}`.toLowerCase().includes(needle)
}

/** Lid values roll with the list: a later option rises from below, an earlier one drops from above. */
const valueVariants: Variants = {
    enter: (change: Change) =>
        change.fly
            ? { opacity: 1, x: change.fly.x, y: change.fly.y, filter: 'blur(0px)' }
            : { opacity: 0, x: 0, y: `${change.dir * 0.5}em`, filter: `blur(${blur.soft}px)` },
    rest: { opacity: 1, x: 0, y: 0, filter: 'blur(0px)' },
    exit: (change: Change) => ({
        opacity: 0,
        x: 0,
        y: change.fly ? '-0.3em' : `${change.dir * -0.45}em`,
        filter: `blur(${blur.subtle}px)`,
        transition: { duration: 0.12, ease: standard }
    })
}
const valueFade: Variants = {
    enter: { opacity: 0 },
    rest: { opacity: 1, x: 0, y: 0, filter: 'blur(0px)' },
    exit: { opacity: 0, transition: { duration: 0.1 } }
}

/** The closed trigger's width, rounded up. offsetWidth rounds to the nearest pixel, and half a pixel short is enough to ellipsize the label. */
const triggerWidth = (node: HTMLElement) => {
    const exact = node.getBoundingClientRect().width,
        rounded = node.offsetWidth
    // Under a scaled ancestor the rect is scaled too, so fall back to the layout width with a pixel of slack.
    return Math.abs(exact - rounded) <= 0.5 ? Math.ceil(exact - 0.01) : rounded + 1
}

export function MorphSelect({
    label,
    hideLabel = false,
    items,
    value,
    selectedValues,
    defaultValue = null,
    onValueChange,
    placeholder = 'Select',
    searchable = 'auto',
    searchPlaceholder,
    panelWidth = 272,
    maxListHeight = 296,
    align = 'start',
    name,
    disabled = false,
    className,
    variant = 'surface',
    size = 'md',
    renderTree,
    title,
    maxTriggerWidth,
    active: activeFilter = false,
    portal = false
}: MorphSelectProps) {
    const revealAnchor = useContext(MorphSelectRevealContext)
    const reduced = useReducedFlag()
    const uid = useId()
    const labelId = `${uid}-label`,
        listId = `${uid}-list`,
        optionId = (index: number) => `${uid}-option-${index}`

    const rootRef = useRef<HTMLDivElement>(null)
    const anchorRef = useRef<HTMLDivElement>(null)
    const portalRef = useRef<HTMLDivElement>(null)
    const shapeRef = useRef<HTMLDivElement>(null)
    const returnFocus = useRef(false)
    const measureRef = useRef<HTMLSpanElement>(null)
    const listFaceRef = useRef<HTMLDivElement>(null)
    const scrollRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const slotRef = useRef<HTMLSpanElement>(null)
    const optionRefs = useRef(new Map<string, HTMLElement>())

    const sections = useMemo(() => normalize(items), [items])
    const all = useMemo(() => sections.flatMap((section) => section.options), [sections])
    const indexOf = useMemo(() => new Map(all.map((option, index) => [option.value, index])), [all])
    const canSearch = searchable === 'auto' ? all.length > 8 : searchable

    const [inner, setInner] = useState<string | null>(defaultValue)
    const selected = selectedValues ? (selectedValues[0] ?? null) : value !== undefined ? value : inner
    const selectedOption = selected === null ? undefined : all.find((option) => option.value === selected)

    const [open, setOpen] = useState(false)
    const [floating, setFloating] = useState(false)
    const [scrollClosing, setScrollClosing] = useState(false)
    const scrollOrigins = useRef(new Map<HTMLElement, { start: number; top: number; height: number }>())
    const [portalFontFamily, setPortalFontFamily] = useState<string>()
    const [position, setPosition] = useState({ left: 0, top: 0, width: 0, viewportHeight: 0, align })
    const [query, setQuery] = useState('')
    const [active, setActive] = useState<string | null>(null)
    const [keyboardHighlight, setKeyboardHighlight] = useState(false)
    const [change, setChange] = useState<Change>({ key: 0, value: null, dir: 1, fly: null })

    const needle = query.trim().toLowerCase()
    const visibleSections = useMemo(
        () =>
            needle
                ? sections
                      .map((section) => ({
                          ...section,
                          options: section.options.filter((option) => matches(option, needle))
                      }))
                      .filter((section) => section.options.length)
                : sections,
        [needle, sections]
    )
    const enabled = useMemo(
        () => visibleSections.flatMap((section) => section.options).filter((option) => !option.disabled),
        [visibleSections]
    )
    const current =
        active !== null && enabled.some((option) => option.value === active) ? active : (enabled[0]?.value ?? null)
    const resultCount = visibleSections.reduce((sum, section) => sum + section.options.length, 0)
    const showRows = !selectedValues || open || floating
    const flatOptions = visibleSections.length === 1 && !visibleSections[0].label ? visibleSections[0].options : []
    const windowRows = useOptionWindow(
        scrollRef,
        selectedValues && showRows ? flatOptions.length : 0,
        current === null ? -1 : flatOptions.findIndex((option) => option.value === current),
        2,
        maxListHeight
    )
    const selectedSet = useMemo(() => selectedValues && new Set(selectedValues), [selectedValues])

    /* The shape: one surface whose width, height, and corners spring between the trigger and the open list. */
    const anchorW = useMotionValue<number | string>('auto')
    const shapeW = useMotionValue<number | string>('100%'),
        shapeH = useMotionValue<number | string>('100%'),
        radius = useMotionValue(22)
    const sizes = useRef({ trigger: 0, lid: 0, listW: 0, listH: 0 })
    const portalX = useMotionValue(0),
        portalY = useMotionValue(0)
    const multiPortal = portal && selectedValues !== undefined
    const lockedWidth = useRef<number | null>(null)
    const live = useRef({ open: false, reduced: false, measured: false })
    useLayoutEffect(() => {
        live.current.reduced = reduced
    }, [reduced])

    const place = useCallback(
        (animated: boolean) => {
            const { trigger, lid, listW, listH } = sizes.current
            if (!trigger || !lid) return
            const isOpen = live.current.open
            const next = isOpen
                ? { w: Math.max(lockedWidth.current ?? trigger, listW), h: lid + listH, r: OPEN_RADIUS }
                : { w: trigger, h: lid, r: lid / 2 }
            if (!animated || live.current.reduced || !live.current.measured) {
                anchorW.jump(lockedWidth.current ?? trigger)
                shapeW.jump(next.w)
                shapeH.jump(next.h)
                radius.jump(next.r)
                live.current.measured = true
                if (portal && !isOpen) setFloating(false)
                return
            }
            const lastW = typeof shapeW.get() === 'number' ? (shapeW.get() as number) : next.w
            const lastH = typeof shapeH.get() === 'number' ? (shapeH.get() as number) : next.h
            const lastAnchor = typeof anchorW.get() === 'number' ? (anchorW.get() as number) : trigger
            const transition = next.w * next.h >= lastW * lastH ? GROW : SHRINK
            if (lockedWidth.current !== null) anchorW.jump(lockedWidth.current)
            else if (portalRef.current && !isOpen) anchorW.jump(trigger)
            else animate(anchorW, trigger, trigger < lastAnchor ? NARROW : WIDTH)
            animate(shapeW, next.w, isOpen ? transition : next.w < lastW ? NARROW : WIDTH)
            animate(shapeH, next.h, transition)
            animate(radius, next.r, transition)
        },
        [anchorW, radius, shapeH, shapeW, portal]
    )

    useLayoutEffect(() => {
        const measure = measureRef.current,
            face = listFaceRef.current,
            root = rootRef.current
        if (!measure || !face || !root) return
        const read = () => {
            const previous = sizes.current
            // The open list is never narrower than the trigger; the width goes to CSS directly so a new label never waits on a render.
            root.style.setProperty('--ms-trigger-w', `${triggerWidth(measure)}px`)
            const next = {
                trigger: triggerWidth(measure),
                lid: measure.offsetHeight,
                listW: face.offsetWidth,
                listH: face.offsetHeight
            }
            const changed =
                next.trigger !== previous.trigger ||
                next.lid !== previous.lid ||
                (live.current.open && (next.listW !== previous.listW || next.listH !== previous.listH))
            sizes.current = next
            if (changed) place(live.current.measured)
        }
        read()
        root.dataset.ready = ''
        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(read)
        observer.observe(measure)
        observer.observe(face)
        return () => observer.disconnect()
    }, [place, selectedOption?.label, floating])

    const pendingFocus = useRef<'trigger' | 'input' | null>(null)
    const typeahead = useRef({ buffer: '', at: 0 })
    const close = useCallback((restoreFocus: boolean) => {
        lockedWidth.current = null
        returnFocus.current = restoreFocus
        typeahead.current.buffer = ''
        if (restoreFocus) pendingFocus.current = 'trigger'
        setOpen(false)
    }, [])

    const positionPortal = useCallback(() => {
        const rect = anchorRef.current?.getBoundingClientRect()
        if (!rect) return
        // The portal leaves the workspace's font scope. Keep its visible text in
        // the same font as the inline measurement, including during the handoff.
        if (rootRef.current) setPortalFontFamily(getComputedStyle(rootRef.current).fontFamily)
        const width = Math.max(rect.width, Math.min(panelWidth, window.innerWidth - 32))
        const edge = rect.left + width > window.innerWidth - 8 ? 'end' : rect.right - width < 8 ? 'start' : align
        const panelLeft = Math.max(
            8,
            Math.min(edge === 'end' ? rect.right - width : rect.left, window.innerWidth - 8 - width)
        )
        const left = edge === 'end' ? panelLeft + width - rect.width : panelLeft
        setPosition((previous) =>
            previous.left === left &&
            previous.top === rect.top &&
            previous.width === rect.width &&
            previous.viewportHeight === window.innerHeight &&
            previous.align === edge
                ? previous
                : { left, top: rect.top, width: rect.width, viewportHeight: window.innerHeight, align: edge }
        )
    }, [align, panelWidth])
    useLayoutEffect(() => {
        if (live.current.open === open) return
        live.current.open = open
        // A pick changes the label and closes in the same commit, so both faces are read fresh before the shape moves.
        const face = listFaceRef.current,
            measure = measureRef.current
        if (face && measure) {
            rootRef.current?.style.setProperty('--ms-trigger-w', `${triggerWidth(measure)}px`)
            sizes.current = {
                trigger: triggerWidth(measure),
                lid: measure.offsetHeight,
                listW: face.offsetWidth,
                listH: face.offsetHeight
            }
        }
        place(true)
    }, [open, place])

    useLayoutEffect(() => {
        if (!floating) {
            if (returnFocus.current) {
                returnFocus.current = false
                triggerRef.current?.focus({ preventScroll: true })
            }
            return
        }
        const layer = portalRef.current
        const anchor = anchorRef.current
        if (!layer || !anchor) return
        let openTop: number | undefined
        let revealOnClose = !open
        const syncAnchor = () => {
            const rect = anchor.getBoundingClientRect()
            let shift = 0
            if (open && multiPortal) {
                // Search and option toggles keep the fitted horizontal edge fixed for this session.
                if (rect.top !== openTop) {
                    openTop = rect.top
                    const height = sizes.current.lid + (listFaceRef.current?.offsetHeight ?? 0)
                    const fit = Math.min(
                        Math.max(0, rect.top - 8),
                        Math.max(0, rect.top + height + 8 - position.viewportHeight)
                    )
                    portalY.jump(rect.top - position.top - fit)
                }
            } else {
                const left = position.align === 'end' ? rect.right - position.width : rect.left
                portalX.jump(left - position.left)
                portalY.jump(rect.top - position.top)
                const height = shapeH.get()
                if (open && typeof height === 'number')
                    shift = Math.min(
                        Math.max(0, rect.top - 8),
                        Math.max(0, rect.top + height + 8 - position.viewportHeight)
                    )
            }
            // The dock has already rendered its spring, or the browser has already scrolled.
            // Write in this frame so the floating surface and the inline edge paint together.
            const transform = `translate3d(${portalX.get()}px, ${portalY.get() - shift}px, 0)`
            if (layer.style.transform !== transform) layer.style.transform = transform
        }
        const followAnchor = () => {
            if (revealOnClose) {
                // The anchor now has the selected label's measured width.
                revealOnClose = false
                revealAnchor?.(anchor)
            }
            syncAnchor()
            if (
                !open &&
                ![anchorW, shapeW, shapeH, radius].some((value) => value.isAnimating()) &&
                !shapeRef.current?.getAnimations().some((animation) => animation.playState === 'running')
            )
                setFloating(false)
        }
        syncAnchor()
        frame.postRender(followAnchor, true)
        const origins = scrollOrigins.current
        const onScroll = (event: Event) => {
            syncAnchor()
            const node = event.currentTarget === document ? document.scrollingElement : event.currentTarget
            if (!(node instanceof HTMLElement)) return
            const origin = origins.get(node)
            if (!origin) return
            const { scrollTop, scrollHeight } = node
            // A shorter filtered timeline can clamp native scrollTop before this event arrives.
            if (scrollHeight < origin.height && scrollTop < origin.top) origin.start = scrollTop
            const moved = scrollTop !== origin.top
            origin.top = scrollTop
            origin.height = scrollHeight
            if (!open && moved) setScrollClosing(true)
            if (open && Math.abs(scrollTop - origin.start) > 20) {
                setScrollClosing(true)
                close(false)
            }
        }
        const onResize = () => {
            if (live.current.open && anchorRef.current) revealAnchor?.(anchorRef.current)
            portalX.jump(0)
            positionPortal()
        }
        const targets = [...origins.keys()].map((node) => (node === document.scrollingElement ? document : node))
        for (const node of targets) node.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('resize', onResize)
        const strip = anchorRef.current?.closest('.activity-filter-viewport')
        let previousWidth = strip?.clientWidth
        const resize = new ResizeObserver(() => {
            if (strip && strip.clientWidth !== previousWidth) {
                previousWidth = strip.clientWidth
                onResize()
            }
        })
        if (strip) resize.observe(strip)
        return () => {
            cancelFrame(followAnchor)
            resize.disconnect()
            for (const node of targets) node.removeEventListener('scroll', onScroll)
            window.removeEventListener('resize', onResize)
        }
    }, [
        floating,
        open,
        multiPortal,
        revealAnchor,
        positionPortal,
        close,
        position,
        portalX,
        portalY,
        anchorW,
        shapeW,
        shapeH,
        radius
    ])

    useLayoutEffect(() => {
        const shape = shapeRef.current
        if (!scrollClosing || !shape) return
        // CSS keeps the original timing of transitions already waiting out the normal close delay.
        for (const animation of shape.getAnimations({ subtree: true })) {
            const effect = animation.effect
            if (!(animation instanceof CSSTransition && effect instanceof KeyframeEffect && effect.target === shape))
                continue
            const delay = effect.getTiming().delay ?? 0
            if (delay > 0 && typeof animation.currentTime === 'number') {
                animation.currentTime = Math.max(0, animation.currentTime - delay)
                effect.updateTiming({ delay: 0 })
            }
        }
    }, [scrollClosing])

    /* The highlight glides between options on its own spring and fades when nothing is active. */
    const hy = useMotionValue(0),
        hh = useMotionValue(0),
        ho = useMotionValue(0)
    const scrollIntent = useRef(false)
    useLayoutEffect(() => {
        const node = open && current !== null ? optionRefs.current.get(current) : undefined
        if (!node) {
            animate(ho, 0, { duration: reduced || !open ? 0 : 0.12, ease: standard })
            return
        }
        const top = node.offsetTop,
            height = node.offsetHeight
        if (ho.get() < 0.05 || reduced) {
            hy.jump(top)
            hh.jump(height)
        } else {
            animate(hy, top, GLIDE)
            animate(hh, height, GLIDE)
        }
        animate(ho, 1, { duration: reduced ? 0 : 0.12, ease: enter })
        const scroller = scrollRef.current
        if (scroller && scrollIntent.current) {
            scrollIntent.current = false
            const pad = 6
            if (top < scroller.scrollTop + pad) scroller.scrollTop = top - pad
            else if (top + height > scroller.scrollTop + scroller.clientHeight - pad)
                scroller.scrollTop = top + height - scroller.clientHeight + pad
        }
    }, [current, hh, ho, hy, open, reduced, visibleSections])

    /* Focus lands in the lid: the search field when there is one, otherwise the trigger that keeps the active option. */
    useLayoutEffect(() => {
        const target = pendingFocus.current
        pendingFocus.current = null
        if (target === 'input') inputRef.current?.focus({ preventScroll: true })
        if (target === 'trigger') triggerRef.current?.focus({ preventScroll: true })
    }, [open])

    /** Space opens and picks on keydown; the click a button fires on the matching keyup must not undo it. */
    const suppressClick = useRef(false)
    const [announcement, setAnnouncement] = useState('')

    const openList = (focus?: string | null, seed = '') => {
        if (disabled || open) return
        if (portal) {
            setScrollClosing(false)
            const origins = scrollOrigins.current
            origins.clear()
            for (let node = anchorRef.current?.parentElement; node; node = node.parentElement) {
                if (node === document.scrollingElement || /(auto|scroll|overlay)/.test(getComputedStyle(node).overflow))
                    origins.set(node, { start: node.scrollTop, top: node.scrollTop, height: node.scrollHeight })
            }
        }
        setQuery(seed)
        setActive(focus !== undefined ? focus : selected)
        scrollIntent.current = true
        pendingFocus.current = canSearch ? 'input' : 'trigger'
        setAnnouncement('')
        returnFocus.current = false
        if (multiPortal) {
            const width = anchorRef.current?.getBoundingClientRect().width ?? sizes.current.trigger
            lockedWidth.current = width
            anchorW.jump(width)
        }
        if (portal && (!floating || multiPortal)) {
            portalX.jump(0)
            portalY.jump(0)
            positionPortal()
            setFloating(true)
        }
        setOpen(true)
    }

    const commit = (option: MorphSelectOption | undefined, source?: HTMLElement | null) => {
        if (!option || option.disabled) return
        if (selectedValues) {
            onValueChange?.(option.value, option)
            setActive(option.value)
            inputRef.current?.select()
            return
        }
        if (option.value !== selected) {
            let fly: Change['fly'] = null
            const slot = slotRef.current
            const part = source?.querySelector<HTMLElement>("[data-part='value']")
            if (!reduced && !option.shortLabel && part && slot) {
                const from = part.getBoundingClientRect(),
                    to = slot.getBoundingClientRect()
                fly = { x: from.left - to.left, y: from.top + from.height / 2 - (to.top + to.height / 2) }
            }
            const from = selected === null ? -1 : (indexOf.get(selected) ?? -1),
                to = indexOf.get(option.value) ?? 0
            setChange((last) => ({
                key: last.key + 1,
                value: option.value,
                dir: from < 0 ? 1 : Math.sign(to - from) || 1,
                fly
            }))
            if (value === undefined) setInner(option.value)
            onValueChange?.(option.value, option)
        }
        close(true)
    }

    const typeTo = (char: string) => {
        const now = performance.now(),
            state = typeahead.current
        state.buffer = now - state.at > TYPEAHEAD_RESET ? char : state.buffer + char
        state.at = now
        const buffer = state.buffer.toLowerCase()
        const repeated = buffer.split('').every((letter) => letter === buffer[0])
        const search = repeated ? buffer.charAt(0) : buffer
        const pool = all.filter((option) => !option.disabled)
        const from = open ? current : selected
        const at = pool.findIndex((option) => option.value === from)
        const offset = repeated || buffer.length === 1 ? 1 : 0
        const ordered = [...pool.slice(at + offset), ...pool.slice(0, at + offset)]
        return ordered.find((option) => option.label.toLowerCase().startsWith(search))
    }

    const move = (to: string | null | undefined) => {
        if (to === undefined || to === null) return
        scrollIntent.current = true
        setActive(to)
    }

    const onKey = (event: ReactKeyboardEvent<HTMLElement>, fromInput: boolean) => {
        setKeyboardHighlight(true)
        const { key } = event
        if (key === ' ' && !fromInput) suppressClick.current = true
        const printable = key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey
        const typing = performance.now() - typeahead.current.at < TYPEAHEAD_RESET && typeahead.current.buffer.length > 0

        // The closing face is still portaled; Tab must retain the toolbar's order
        // until that face has handed focus back to its inline trigger.
        if (!open && !(floating && key === 'Tab')) {
            if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || (key === ' ' && !typing)) {
                event.preventDefault()
                openList()
                return
            }
            if (key === 'Home' || key === 'End') {
                event.preventDefault()
                const pool = all.filter((option) => !option.disabled)
                openList((key === 'Home' ? pool[0] : pool[pool.length - 1])?.value ?? null)
                return
            }
            if (printable) {
                event.preventDefault()
                if (canSearch) openList(undefined, key)
                else {
                    const hit = typeTo(key)
                    openList(hit?.value ?? selected)
                }
            }
            return
        }

        const caretKeys = fromInput && query.length > 0
        if (
            renderTree &&
            open &&
            (key === 'ArrowDown' ||
                key === 'ArrowUp' ||
                key === 'PageDown' ||
                key === 'PageUp' ||
                (!caretKeys && (key === 'Home' || key === 'End')))
        ) {
            event.preventDefault()
            const tree = (portalRef.current ?? rootRef.current)?.querySelector<HTMLElement>("[role='tree']")
            const rows = [...(tree?.querySelectorAll<HTMLElement>("[role='treeitem']") ?? [])]
            const selectedRow = rows.findIndex((row) => row.getAttribute('aria-selected') === 'true')
            const at = Math.max(0, selectedRow >= 0 ? selectedRow : rows.findIndex((row) => row.tabIndex === 0))
            const to =
                key === 'Home'
                    ? 0
                    : key === 'End'
                      ? rows.length - 1
                      : key === 'PageDown'
                        ? Math.min(rows.length - 1, at + PAGE)
                        : key === 'PageUp'
                          ? Math.max(0, at - PAGE)
                          : at
            const row = rows[to]
            row?.focus({ preventScroll: true })
            row?.scrollIntoView({ block: 'nearest' })
            return
        }
        if (renderTree && key === 'Tab') return

        const at = enabled.findIndex((option) => option.value === current)
        switch (key) {
            case 'ArrowDown':
                event.preventDefault()
                move(enabled[Math.min(enabled.length - 1, at + 1)]?.value)
                return
            case 'ArrowUp':
                event.preventDefault()
                if (event.altKey) {
                    commit(enabled[at], optionRefs.current.get(current ?? ''))
                    return
                }
                move(enabled[Math.max(0, at - 1)]?.value)
                return
            case 'PageDown':
                event.preventDefault()
                move(enabled[Math.min(enabled.length - 1, at + PAGE)]?.value)
                return
            case 'PageUp':
                event.preventDefault()
                move(enabled[Math.max(0, at - PAGE)]?.value)
                return
            case 'Home':
                if (caretKeys) return
                event.preventDefault()
                move(enabled[0]?.value)
                return
            case 'End':
                if (caretKeys) return
                event.preventDefault()
                move(enabled[enabled.length - 1]?.value)
                return
            case 'Enter':
                event.preventDefault()
                commit(enabled[at], optionRefs.current.get(current ?? ''))
                return
            case 'Escape':
                event.preventDefault()
                event.stopPropagation()
                close(true)
                return
            case 'Tab':
                if (portal) {
                    event.preventDefault()
                    const root = rootRef.current
                    const candidates = [
                        ...document.querySelectorAll<HTMLElement>(
                            'button, input, select, textarea, a[href], [tabindex]'
                        )
                    ].filter(
                        (node) =>
                            node.tabIndex >= 0 &&
                            !node.matches(':disabled') &&
                            !node.closest('[inert]') &&
                            !portalRef.current?.contains(node) &&
                            !root?.contains(node) &&
                            !node.contains(root) &&
                            node.getClientRects().length
                    )
                    const direction = event.shiftKey
                        ? Node.DOCUMENT_POSITION_PRECEDING
                        : Node.DOCUMENT_POSITION_FOLLOWING
                    const ordered = candidates.filter((node) => root && root.compareDocumentPosition(node) & direction)
                    const next = event.shiftKey ? ordered.at(-1) : ordered[0]
                    close(false)
                    next?.focus()
                    return
                }
                close(false)
                return
        }
        if (fromInput) return
        if (key === ' ' && !typing) {
            event.preventDefault()
            commit(enabled[at], optionRefs.current.get(current ?? ''))
            return
        }
        if (printable) {
            event.preventDefault()
            move(typeTo(key)?.value)
        }
    }

    // A press outside or focus leaving the control folds the list back into the trigger.
    useEffect(() => {
        if (!open) return
        const down = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node) && !portalRef.current?.contains(event.target as Node))
                close(false)
        }
        document.addEventListener('pointerdown', down)
        return () => document.removeEventListener('pointerdown', down)
    }, [close, open])
    const onBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
        const next = event.relatedTarget
        if (next && !event.currentTarget.contains(next) && !portalRef.current?.contains(next)) {
            returnFocus.current = false
            if (open) close(false)
        }
    }

    const onQuery = (next: string) => {
        setQuery(next)
        setActive(null)
        scrollIntent.current = true
        if (scrollRef.current) scrollRef.current.scrollTop = 0
        const text = next.trim().toLowerCase()
        const count = text ? all.filter((option) => matches(option, text)).length : all.length
        setAnnouncement(text ? (count ? `${count} ${count === 1 ? 'option' : 'options'}` : 'No matches') : '')
    }

    const renderValue = (option: MorphSelectOption | undefined) =>
        option ? (
            <>
                {option.icon && (
                    <span className={styles.icon} aria-hidden="true">
                        {option.icon}
                    </span>
                )}
                <span className={styles.valueText}>{option.shortLabel ?? option.label}</span>
                {selectedValues && selectedValues.length > 1 && (
                    <span className={styles.extraCount}>+{(selectedValues.length - 1).toLocaleString()}</span>
                )}
            </>
        ) : (
            <span className={styles.placeholder}>{placeholder}</span>
        )

    const showSearch = open && canSearch
    const layerKey = selected ?? '__empty'
    const changeForLayer: Change = change.value === selected ? change : { ...change, fly: null }
    const rootStyle = {
        '--ms-panel-w': `${panelWidth}px`,
        '--ms-list-max': `${maxListHeight}px`,
        '--ms-trigger-max': maxTriggerWidth ? `${maxTriggerWidth}px` : undefined
    } as CSSProperties

    const surface = (
        <motion.div
            ref={shapeRef}
            className={styles.shape}
            style={{ width: shapeW, height: shapeH, borderRadius: radius }}
        >
            <div className={styles.lid}>
                <button
                    ref={triggerRef}
                    type="button"
                    className={styles.trigger}
                    title={title}
                    role="combobox"
                    aria-labelledby={labelId}
                    aria-describedby={selectedValues && title ? `${uid}-selection` : undefined}
                    aria-haspopup={renderTree ? 'tree' : 'listbox'}
                    aria-expanded={open}
                    aria-controls={listId}
                    aria-activedescendant={
                        open && !renderTree && !canSearch && current !== null
                            ? optionId(indexOf.get(current) ?? 0)
                            : undefined
                    }
                    disabled={disabled}
                    inert={showSearch || undefined}
                    tabIndex={showSearch ? -1 : 0}
                    onClick={() => {
                        if (suppressClick.current) {
                            suppressClick.current = false
                            return
                        }
                        if (open) close(true)
                        else openList()
                    }}
                    onKeyDown={(event) => onKey(event, false)}
                    onKeyUp={(event) => {
                        if (event.key === ' ')
                            window.setTimeout(() => {
                                suppressClick.current = false
                            })
                    }}
                >
                    <span ref={slotRef} className={styles.slot} data-hidden={showSearch || undefined}>
                        <AnimatePresence initial={false} custom={changeForLayer}>
                            <motion.span
                                key={layerKey}
                                className={styles.layer}
                                custom={changeForLayer}
                                variants={reduced ? valueFade : valueVariants}
                                initial="enter"
                                animate="rest"
                                exit="exit"
                                transition={
                                    reduced
                                        ? { duration: 0.12 }
                                        : changeForLayer.fly
                                          ? { x: FLY, y: FLY, opacity: { duration: 0 } }
                                          : {
                                                y: GLIDE,
                                                opacity: { duration: 0.2, ease: enter },
                                                filter: { duration: 0.22, ease: enter }
                                            }
                                }
                            >
                                {renderValue(selectedOption)}
                            </motion.span>
                        </AnimatePresence>
                    </span>
                </button>

                {canSearch && (
                    <motion.div
                        className={styles.searchRow}
                        inert={!showSearch || undefined}
                        aria-hidden={!showSearch || undefined}
                        initial={false}
                        animate={
                            showSearch
                                ? { opacity: 1, filter: 'blur(0px)' }
                                : { opacity: 0, filter: reduced ? 'blur(0px)' : `blur(${blur.subtle}px)` }
                        }
                        transition={
                            showSearch
                                ? { duration: 0.18, ease: enter, delay: reduced ? 0 : 0.04 }
                                : { duration: 0.1, ease: standard }
                        }
                    >
                        <Search className={styles.searchIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
                        <input
                            ref={inputRef}
                            className={styles.input}
                            type="text"
                            role="combobox"
                            aria-label={`Search ${label.toLowerCase()}`}
                            aria-expanded={open}
                            aria-haspopup={renderTree ? 'tree' : 'listbox'}
                            aria-controls={listId}
                            aria-autocomplete="list"
                            aria-activedescendant={
                                open && !renderTree && current !== null
                                    ? optionId(indexOf.get(current) ?? 0)
                                    : undefined
                            }
                            placeholder={searchPlaceholder ?? selectedOption?.label ?? 'Search'}
                            value={query}
                            autoComplete="off"
                            spellCheck={false}
                            onChange={(event) => onQuery(event.target.value)}
                            onKeyDown={(event) => onKey(event, true)}
                        />
                        <AnimatePresence initial={false}>
                            {query && (
                                <motion.button
                                    key="clear"
                                    type="button"
                                    className={styles.clear}
                                    aria-label="Clear search"
                                    onPointerDown={(event) => event.preventDefault()}
                                    onClick={() => {
                                        onQuery('')
                                        inputRef.current?.focus()
                                    }}
                                    initial={{ opacity: 0, scale: 0.6 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.1 } }}
                                    transition={reduced ? { duration: 0 } : GLIDE}
                                >
                                    <X size={14} strokeWidth={1.75} aria-hidden="true" />
                                </motion.button>
                            )}
                        </AnimatePresence>
                        <button
                            type="button"
                            className={styles.closeHit}
                            aria-label={`Close ${label.toLowerCase()}`}
                            onClick={() => close(true)}
                        />
                    </motion.div>
                )}

                <motion.span
                    className={styles.chevron}
                    aria-hidden="true"
                    initial={false}
                    animate={{ rotate: open ? 180 : 0 }}
                    transition={reduced ? { duration: 0 } : GLIDE}
                >
                    <ChevronDown size={16} strokeWidth={1.75} />
                </motion.span>
            </div>

            <motion.div
                ref={listFaceRef}
                className={styles.listFace}
                inert={!open || undefined}
                aria-hidden={!open || undefined}
                initial={false}
                animate={
                    open
                        ? { opacity: 1, y: 0, filter: 'blur(0px)' }
                        : {
                              opacity: 0,
                              y: reduced ? 0 : -6,
                              filter: reduced ? 'blur(0px)' : `blur(${blur.subtle}px)`
                          }
                }
                transition={
                    open
                        ? {
                              y: GROW,
                              opacity: { duration: 0.2, ease: enter, delay: reduced ? 0 : 0.04 },
                              filter: { duration: 0.22, ease: enter, delay: 0.04 }
                          }
                        : { duration: 0.1, ease: standard }
                }
            >
                <ScrollArea
                    viewportRef={scrollRef}
                    viewportClassName={styles.scroll}
                    maxHeight={maxListHeight}
                    fade={8}
                >
                    {renderTree ? (
                        renderTree({
                            id: listId,
                            query,
                            selected,
                            select: (next) => commit(all.find((option) => option.value === next)),
                            close: () => close(true)
                        })
                    ) : (
                        <div
                            id={listId}
                            className={styles.options}
                            role="listbox"
                            aria-multiselectable={selectedValues ? true : undefined}
                            aria-labelledby={labelId}
                        >
                            <motion.span
                                className={styles.highlight}
                                style={{ y: hy, height: hh, opacity: ho }}
                                aria-hidden="true"
                            />
                            {showRows &&
                                visibleSections.map((section) => {
                                    const rows = optionRows(section.options, windowRows).map(({ option, row }) => {
                                        const index = indexOf.get(option.value) ?? 0
                                        const isSelected = selectedSet
                                                ? selectedSet.has(option.value)
                                                : option.value === selected,
                                            isActive = option.value === current
                                        const element = (
                                            <div
                                                key={option.value}
                                                id={optionId(index)}
                                                role="option"
                                                aria-posinset={row && row.index + 1}
                                                aria-setsize={row && section.options.length}
                                                data-index={row?.index}
                                                style={row && { position: 'absolute', insetInline: 0, top: row.start }}
                                                title={option.description ?? option.label}
                                                aria-selected={isSelected}
                                                aria-disabled={option.disabled || undefined}
                                                tabIndex={-1}
                                                onKeyDown={(event) => {
                                                    if (event.key === 'Enter' || event.key === ' ') {
                                                        event.preventDefault()
                                                        commit(option, event.currentTarget)
                                                    }
                                                }}
                                                className={styles.option}
                                                data-active={isActive || undefined}
                                                ref={(node) => {
                                                    if (node && row) windowRows?.measureElement(node)
                                                    if (node) optionRefs.current.set(option.value, node)
                                                    else optionRefs.current.delete(option.value)
                                                }}
                                                onPointerMove={(event) => {
                                                    setKeyboardHighlight(false)
                                                    if (
                                                        event.pointerType === 'mouse' &&
                                                        !option.disabled &&
                                                        option.value !== current
                                                    )
                                                        setActive(option.value)
                                                }}
                                                onPointerDown={(event) => event.preventDefault()}
                                                onClick={(event) => commit(option, event.currentTarget)}
                                            >
                                                <span className={styles.optionValue} data-part="value">
                                                    {option.icon && (
                                                        <span className={styles.icon} aria-hidden="true">
                                                            {option.icon}
                                                        </span>
                                                    )}
                                                    <span className={styles.valueText}>{option.label}</span>
                                                </span>
                                                {option.meta && <span className={styles.meta}>{option.meta}</span>}
                                                <span
                                                    className={styles.check}
                                                    data-on={isSelected || undefined}
                                                    aria-hidden="true"
                                                >
                                                    <Check size={16} strokeWidth={1.75} />
                                                </span>
                                            </div>
                                        )
                                        return option.description ? (
                                            <Tooltip
                                                key={option.value}
                                                side="top"
                                                activeDescendant={open && keyboardHighlight && isActive}
                                                content={<span>{option.description}</span>}
                                            >
                                                {element}
                                            </Tooltip>
                                        ) : (
                                            element
                                        )
                                    })
                                    return section.label ? (
                                        <div
                                            key={section.key}
                                            role="group"
                                            aria-labelledby={`${uid}-${section.key}`}
                                            className={styles.group}
                                        >
                                            <div
                                                id={`${uid}-${section.key}`}
                                                className={styles.groupLabel}
                                                role="presentation"
                                            >
                                                {section.label}
                                            </div>
                                            {rows}
                                        </div>
                                    ) : (
                                        <div
                                            key={section.key}
                                            role="presentation"
                                            className={styles.group}
                                            style={windowRows && { height: windowRows.getTotalSize() }}
                                        >
                                            {rows}
                                        </div>
                                    )
                                })}
                            {resultCount === 0 && <p className={styles.empty}>No matches for “{query.trim()}”</p>}
                        </div>
                    )}
                </ScrollArea>
            </motion.div>
        </motion.div>
    )

    return (
        <div
            ref={rootRef}
            className={[styles.root, className].filter(Boolean).join(' ')}
            style={rootStyle}
            data-open={open || undefined}
            data-portaled={floating || undefined}
            data-align={align}
            data-disabled={disabled || undefined}
            data-active-filter={activeFilter || undefined}
            data-variant={variant}
            data-size={size}
            onBlur={onBlur}
        >
            <span id={labelId} className={hideLabel ? styles.srOnly : styles.label}>
                {label}
            </span>
            {selectedValues && title && (
                <span id={`${uid}-selection`} className={styles.srOnly}>
                    {title}
                </span>
            )}

            <motion.div
                ref={anchorRef}
                className={styles.anchor}
                data-part="anchor"
                style={{ width: anchorW }}
                tabIndex={-1}
            >
                {/* Use the same typography and padding for the hidden measurement and the visible trigger. */}
                <span ref={measureRef} className={`${styles.trigger} ${styles.measure}`} aria-hidden="true">
                    {renderValue(selectedOption)}
                </span>

                {floating
                    ? createPortal(
                          <div
                              ref={portalRef}
                              data-floating=""
                              className={[styles.root, className].filter(Boolean).join(' ')}
                              data-open={open || undefined}
                              data-scroll-closing={scrollClosing || undefined}
                              data-align={position.align}
                              data-active-filter={activeFilter || undefined}
                              data-variant={variant}
                              data-size={size}
                              data-ready=""
                              style={
                                  {
                                      ...rootStyle,
                                      fontFamily: portalFontFamily,
                                      '--ms-trigger-w': `${lockedWidth.current ?? sizes.current.trigger}px`,
                                      '--ms-list-max': `${Math.min(maxListHeight, Math.max(48, position.viewportHeight - sizes.current.lid - 24))}px`,
                                      position: 'fixed',
                                      left: position.left,
                                      top: position.top,
                                      width: position.width,
                                      height: sizes.current.lid,
                                      zIndex: 80
                                  } as CSSProperties
                              }
                          >
                              {surface}
                          </div>,
                          document.body
                      )
                    : surface}
            </motion.div>

            {name &&
                (selectedValues ?? [selected ?? '']).map((entry) => (
                    <input key={entry} type="hidden" name={name} value={entry} />
                ))}
            <span className={styles.srOnly} role="status" aria-live="polite">
                {announcement}
            </span>
        </div>
    )
}

export default MorphSelect
