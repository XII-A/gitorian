import type { Repository, State } from '../shared/model'

export function timezoneOptions(current: string) {
    return [...new Set(['UTC', current, ...Intl.supportedValuesOf('timeZone')])]
        .filter(Boolean)
        .sort()
        .map((value) => ({ value, label: value.replaceAll('_', ' ') }))
}

// Key order can change when the editor normalizes a saved document.
function serializeTemplate(template: State['settings']['template']) {
    return JSON.stringify(template, (_, item: unknown) =>
        item && typeof item === 'object' && !Array.isArray(item)
            ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
            : item
    )
}

export type RepositoryPatch = Partial<Pick<Repository, 'base' | 'remote' | 'trackingStart' | 'removed' | 'emails'>>

// Keep only deliberate edits so locating a folder or refreshing Git can update all other fields.
export function repositoryPatch(
    saved: Repository,
    { base, remote, trackingStart, removed, emails }: Repository
): RepositoryPatch {
    const patch: RepositoryPatch = {}
    if (base !== saved.base) patch.base = base
    if (remote !== saved.remote) patch.remote = remote
    if (trackingStart !== saved.trackingStart) patch.trackingStart = trackingStart
    if (removed !== saved.removed) patch.removed = removed
    if (emails.length !== saved.emails.length || emails.some((email, i) => email !== saved.emails[i]))
        patch.emails = emails
    return patch
}

/** Compare only staged fields. Folder locations, account assignments and imports take effect immediately. */
export function settingsChanges(settings: State['settings'], repositories: Repository[], saved: State) {
    const previous = saved.settings
    const preferences =
        settings.weekStart !== previous.weekStart ||
        settings.timezone !== previous.timezone ||
        settings.refreshMinutes !== previous.refreshMinutes
    const template =
        settings.template !== previous.template &&
        serializeTemplate(settings.template) !== serializeTemplate(previous.template)
    const byId = new Map(saved.repositories.map((repository) => [repository.id, repository]))
    const changed = repositories.filter((repository) => {
        const before = byId.get(repository.id)
        return before && Object.keys(repositoryPatch(before, repository)).length > 0
    })
    return { preferences, template, repositories: changed, dirty: preferences || template || changed.length > 0 }
}
