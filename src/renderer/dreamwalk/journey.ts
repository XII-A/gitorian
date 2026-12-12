import type { Activity } from '../../shared/model'
import type { ActivityDayGroup } from '../activity-projection'
import { offsetDay } from '../hub-model'

export const trainName = 'The night train'
export const places = [
    'Platform zero',
    'The waiting room',
    'The drowned district',
    'Orchard of masks',
    'Dead channel',
    'The last screening',
    'Return address'
]

export interface Day {
    day: number
    date: string
    items: Activity[]
    objects: { first: number; count: number }[]
}

// The Hub already resolved local dates and request lifecycles. Keep that snapshot
// even if a background refresh reorders the timeline. A door always changes days.
// On crowded days each physical object holds a consecutive run of records.
export function createJourney(week: string, groups: ActivityDayGroup[], focusedDay?: string) {
    const byDate = new Map(groups)
    const days: Day[] = places.map((_, day) => {
        const date = offsetDay(week, day)
        const items = byDate.get(date)?.slice().reverse() ?? []
        const count = Math.min(6, items.length)
        const boundary = (i: number) => Math.ceil((i * items.length) / count)
        const objects = Array.from({ length: count }, (_, i) => ({
            first: boundary(i),
            count: boundary(i + 1) - boundary(i)
        }))
        return { day, date, items, objects }
    })
    const start = days.find((day) => day.date === focusedDay)?.day ?? days.find((day) => day.items.length)?.day ?? 0
    return { days, start, total: days.reduce((sum, day) => sum + day.items.length, 0) }
}

export type Journey = ReturnType<typeof createJourney>

export function nextMemory(days: Day[], from: number, seen: ReadonlySet<string>, after = -1) {
    // Looking at an object doesn't mark any of its contents visited.
    for (let i = 0; i <= days.length; i++) {
        const day = (from + i) % days.length
        const items = days[day].items
        const end = i === days.length ? after + 1 : items.length
        for (let slot = i === 0 ? after + 1 : 0; slot < end; slot++) {
            if (!seen.has(items[slot].id)) return { day, slot }
        }
    }
}
