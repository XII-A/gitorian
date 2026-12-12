import type { Activity } from '../../shared/model'
import { hasFileStatistics, summarizeChanges } from '../../shared/change-statistics'
import { activityLabel } from '../activity-label'
import { changeKind, changeLabels, orderedFiles } from '../activity-details'
import { formatDay } from '../workspace-model'
import { places, type Day } from './journey'

export interface Page {
    title: string
    text: string
}

export interface Inscription {
    id: string
    date: string
    time: string
    kind: string
    project: string
    author: string
    message: Page
}

const quiet = [
    ['No departures', 'There is a single ticket in the tray. The paper is still warm.'],
    ['No calls', 'Breathing on the other end. When you hold your breath, it stops.'],
    ['No signal', 'In the pocket of a drowned coat, a photograph of this very street.'],
    ['A blank offering', 'There is a crease for every time someone has opened it.'],
    ['No transmission', 'Seven seconds of the room behind you. Someone crosses the frame.'],
    ['No screening', 'The credits roll. Every part is played by the same person.'],
    ['An empty envelope', 'Held up to the light, it contains the shadow of a key.']
]

// The week snapshot owns the title, placement and kind, even when the storage
// record has a different date or is one half of a pull request lifecycle.
export function inscription(day: Day, slot: number, repository: (id: string) => string, timezone: string): Inscription {
    const date = formatDay(day.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    const item = day.items[slot]
    if (!item) {
        const [title, text] = quiet[day.day]
        return {
            id: day.date,
            date,
            time: '',
            kind: 'No activity',
            project: places[day.day],
            author: '',
            message: { title, text }
        }
    }
    const { title, reference, kind } = activityLabel(item)
    const time =
        item.date.length === 10
            ? ''
            : new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(
                  new Date(item.date)
              )
    const description = item.description.trim()
    const text =
        description === title
            ? ''
            : description.startsWith(title + '. ')
              ? description.slice(title.length + 2)
              : description
    return {
        id: item.id,
        date,
        time,
        kind: [kind, reference].filter(Boolean).join(' '),
        project: repository(item.repositoryId),
        author: item.author,
        message: { title, text }
    }
}

// Only print a short excerpt from inside a unified diff hunk. Never treat the
// +++ and --- file headers, repository diagnostics or binary data as source.
function excerpt(patch: string) {
    const lines: string[] = []
    let hunk = false
    for (const match of patch.matchAll(/[^\n]+/g)) {
        const line = match[0]
        if (line.startsWith('diff --')) hunk = false
        if (line.startsWith('@@ ')) hunk = true
        if (!hunk || !['+', '-'].includes(line[0])) continue
        const body = line.slice(1).trim()
        if (!body) continue
        lines.push((line.startsWith('+') ? '+ ' : '− ') + (body.length > 160 ? body.slice(0, 159) + '…' : body))
        if (lines.length >= 8) break
    }
    return lines
}

export function changePages(files: Activity['files'], patch?: string): Page {
    const { total, binaryFiles } = summarizeChanges(files)
    const counts = total && binaryFiles < files.length ? `   +${total.additions}  −${total.deletions}` : ''
    const title = files.length
        ? `${files.length} changed file${files.length === 1 ? '' : 's'}${counts}`
        : 'No files changed'
    const list = orderedFiles(files).map(({ name, status, previousName, lineStats }) => {
        const change =
            lineStats === undefined
                ? 'counts unavailable'
                : lineStats === null
                  ? 'binary'
                  : `+${lineStats.additions}  −${lineStats.deletions}`
        const path = previousName ? previousName + ' → ' + name : name
        return `${changeLabels[changeKind(status)]}  ${path}   ${change}`
    })
    const sample = patch ? excerpt(patch) : []
    if (sample.length) list.push('', 'From the patch', ...sample)
    return { title, text: list.join('\n') }
}

// This read is explicit (F), never a prefetch on approach. Only commits ask
// for a patch. A request's file list doesn't require capturing a new revision.
export async function readChanges(item: Activity, restoreId?: string): Promise<Page> {
    const fallback = () =>
        hasFileStatistics(item)
            ? changePages(item.files)
            : {
                  title: 'Changes unavailable',
                  text: 'The message is still here. Turn the page back and try again.'
              }
    if (item.kind !== 'commit' && hasFileStatistics(item)) return changePages(item.files)
    try {
        const reply = await window.journal.invoke({
            type: 'details',
            activityId: item.id,
            content: item.kind === 'commit' ? 'diff' : 'files'
        })
        const fresh = reply.state.activities.find((candidate) => candidate.id === item.id)
        if (
            reply.detailError ||
            reply.state.restoreId !== restoreId ||
            !fresh ||
            fresh.sha !== item.sha ||
            fresh.sourceVersion !== item.sourceVersion ||
            !fresh.filesLoaded
        )
            return fallback()
        return changePages(fresh.files, reply.diff)
    } catch {
        return fallback()
    }
}
