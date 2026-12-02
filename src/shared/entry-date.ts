const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
})

export function formatEntryShortDate(date: string) {
    const day = Date.parse(`${date.slice(0, 10)}T12:00:00Z`)
    return Number.isFinite(day) ? shortDate.format(day) : ''
}
