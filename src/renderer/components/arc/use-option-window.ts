import { defaultRangeExtractor, useVirtualizer, type Virtualizer } from '@tanstack/react-virtual'
import type { RefObject } from 'react'

/** Keep the keyboard's active descendant mounted even when it is outside the visible rows. */
export function useOptionWindow(
    viewport: RefObject<HTMLDivElement | null>,
    count: number,
    activeIndex: number,
    gap = 0,
    height = 300
) {
    const enabled = count > 100
    const rows = useVirtualizer({
        count: enabled ? count : 0,
        enabled,
        getScrollElement: () => viewport.current,
        estimateSize: () => 36,
        gap,
        overscan: 4,
        initialRect: { width: 280, height },
        rangeExtractor: (range) => {
            const indices = defaultRangeExtractor(range)
            if (activeIndex < 0 || activeIndex >= count) return indices
            if (activeIndex < indices[0]) indices.unshift(activeIndex)
            else if (activeIndex > indices[indices.length - 1]) indices.push(activeIndex)
            return indices
        }
    })
    return enabled ? rows : undefined
}

export function optionRows<T>(options: T[], window: Virtualizer<HTMLDivElement, Element> | undefined) {
    return window
        ? window.getVirtualItems().map((row) => ({ option: options[row.index], index: row.index, row }))
        : options.map((option, index) => ({ option, index, row: undefined }))
}
