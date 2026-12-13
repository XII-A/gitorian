import type { Repository } from '../shared/model'

export const allProjects = { value: '', label: 'All projects' }

/** Qualify equal display names with the shortest unique location suffix, nearest directory first. */
export function projectOptions(repositories: Repository[], { includeStopped = false } = {}) {
    const options = includeStopped ? repositories : repositories.filter((repo) => !repo.removed)
    const groups = new Map<string, Repository[]>()
    const nameOf = (repo: Repository) => repo.name.trim() || 'Unnamed repository'
    for (const repo of options) {
        const name = nameOf(repo)
        const group = groups.get(name)
        if (group) group.push(repo)
        else groups.set(name, [repo])
    }
    const qualifiers = new Map<string, string>()
    for (const [name, group] of groups) {
        if (group.length === 1 && name.toLowerCase() !== allProjects.label.toLowerCase()) continue
        const suffixes = group.map((repo) => {
            const parts = (repo.path.trim() || repo.remote.trim()).split(/[\\/]+/).filter(Boolean)
            if (parts.at(-1)?.replace(/\.git$/, '') === name) parts.pop()
            return parts.map((_, index) => parts.slice(-index - 1).join('/'))
        })
        const counts = new Map<string, number>()
        for (const path of suffixes) for (const part of path) counts.set(part, (counts.get(part) ?? 0) + 1)
        group.forEach((repo, i) =>
            qualifiers.set(repo.id, suffixes[i].find((part) => counts.get(part) === 1) ?? repo.id)
        )
    }
    return options.map((repo) => {
        const name = nameOf(repo)
        const qualifier = qualifiers.get(repo.id)
        const path = repo.path.trim() || repo.remote.trim() || repo.id
        return {
            value: repo.id,
            name,
            label: qualifier ? `${qualifier} / ${name}` : name,
            path,
            description: qualifier ? path : undefined
        }
    })
}
