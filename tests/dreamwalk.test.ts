import { expect, it } from 'vitest'
import { createJourney, nextMemory } from '../src/renderer/dreamwalk/journey'
import { changePages } from '../src/renderer/dreamwalk/records'
import { sampleState } from './workspace-fixture'

const activity = sampleState('2026-12-27').activities[0]

it('browses past an object without marking it visited and circles back after the last unseen record', () => {
    const { days } = createJourney('2026-12-27', [
        ['2026-12-27', [{ ...activity, id: 'third' }, { ...activity, id: 'second' }, activity]],
        ['2027-01-01', [{ ...activity, id: 'fourth' }]]
    ])
    const seen = new Set(['second'])
    const next = (from: number, slot: number) => {
        const found = nextMemory(days, from, seen, slot)!
        return days[found.day].items[found.slot].id
    }
    expect(next(0, 0)).toBe('third')
    expect(next(0, 2)).toBe('fourth')
    expect(next(5, 0)).toBe(activity.id)
    seen.add('fourth')
    seen.add('third')
    expect(next(0, 0)).toBe(activity.id)
})

it('walks the projected days across New Year, including quiet days and every record on a busy day', () => {
    const busy = Array.from({ length: 157 }, (_, i) => ({ ...activity, id: String(157 - i) }))
    const { days, start } = createJourney('2026-12-27', [
        ['2027-01-02', [activity]],
        ['2026-12-29', busy]
    ])
    expect(days.map((day) => [day.date, day.items.length])).toEqual([
        ['2026-12-27', 0],
        ['2026-12-28', 0],
        ['2026-12-29', 157],
        ['2026-12-30', 0],
        ['2026-12-31', 0],
        ['2027-01-01', 0],
        ['2027-01-02', 1]
    ])
    expect(days[start].date).toBe('2026-12-29')
    expect(days.flatMap((stop) => stop.items.map((item) => item.id))).toEqual([
        ...Array.from({ length: 157 }, (_, i) => String(i + 1)),
        activity.id
    ])
    expect(
        days[2].objects.flatMap(({ first, count }) => days[2].items.slice(first, first + count).map((item) => item.id))
    ).toEqual(Array.from({ length: 157 }, (_, i) => String(i + 1)))
    expect(days[6].items.map((item) => item.id)).toEqual([activity.id])
    expect(busy[0].id).toBe('157')
})

it('can begin on a chosen quiet day, find unseen work across the week boundary and finish', () => {
    const { days, start } = createJourney(
        '2026-12-27',
        [
            ['2026-12-28', [activity, { ...activity, id: 'earlier' }]],
            ['2026-12-31', [{ ...activity, id: 'later' }]]
        ],
        '2027-01-01'
    )
    expect(days[start].date).toBe('2027-01-01')
    const seen = new Set(['earlier'])
    const next = nextMemory(days, start, seen)!
    expect(days[next.day].items[next.slot].id).toBe(activity.id)
    seen.add(activity.id)
    const last = nextMemory(days, next.day, seen)!
    expect(days[last.day].items[last.slot].id).toBe('later')
    seen.add('later')
    expect(nextMemory(days, last.day, seen)).toBeUndefined()
    const empty = createJourney('2026-12-27', [])
    expect(empty.days[empty.start].date).toBe('2026-12-27')
    expect(nextMemory(empty.days, empty.start, new Set())).toBeUndefined()
})

it('keeps the next doorway on Tuesday even when Monday has more records than objects', () => {
    const monday = Array.from({ length: 7 }, (_, i) => ({ ...activity, id: String(7 - i) }))
    const { days } = createJourney('2026-10-12', [
        ['2026-10-12', monday],
        ['2026-10-13', [activity]]
    ])
    expect(days).toHaveLength(7)
    expect(days[1].date).toBe('2026-10-13')
    expect(
        days[0].objects.map(({ first, count }) => days[0].items.slice(first, first + count).map((item) => item.id))
    ).toEqual([['1', '2'], ['3'], ['4'], ['5'], ['6'], ['7']])
    expect(days[2].objects).toEqual([])
    expect(nextMemory(days, 0, new Set(), 0)).toEqual({ day: 0, slot: 1 })
    expect(nextMemory(days, 0, new Set(), 6)).toEqual({ day: 1, slot: 0 })
})

it('prints file changes and only signs from real patch hunks, keeping binary and missing counts distinct', () => {
    const changes = changePages(
        [
            {
                name: 'core/other.ts',
                previousName: 'core/app.ts',
                status: 'R100',
                lineStats: { additions: 1, deletions: 1 }
            },
            { name: 'flag.png', status: 'A', lineStats: null },
            { name: 'old.ts', status: 'D' }
        ],
        'diff --git a/core/app.ts b/core/other.ts\n--- a/core/app.ts\n+++ b/core/other.ts\n@@ -1 +1 @@\n-before\n+after\n'
    )
    expect(changes.text).toContain('core/app.ts → core/other.ts')
    expect(changes.text).toContain('binary')
    expect(changes.text).toContain('counts unavailable')
    expect(changes.text).toContain('− before\n+ after')
    expect(changes.text).not.toContain('+++')
    expect(changes.title).toBe('3 changed files')
    expect(changePages([], undefined).title).toBe('No files changed')
})
