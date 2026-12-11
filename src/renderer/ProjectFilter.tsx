import { useCallback, useMemo, useState } from 'react'
import type { Repository } from '../shared/model'
import { MorphSelect } from './components/arc/morph-select/morph-select'
import { Combobox } from './components/arc/combobox/combobox'
import { allProjects, projectOptions } from './project-options'
import './project-filter.css'

export function useProjectFilter(repositories: Repository[]) {
    const options = useMemo(() => projectOptions(repositories), [repositories])
    const [ids, setIds] = useState<string[]>([])
    const available = useMemo(() => new Set(options.map((option) => option.value)), [options])
    if (ids.some((id) => !available.has(id))) setIds(ids.filter((id) => available.has(id)))
    const clear = useCallback(() => setIds((current) => (current.length ? [] : current)), [])
    const toggle = (id: string) => {
        if (!id) clear()
        else setIds((current) => (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))
    }
    return { options, ids, clear, toggle }
}

export function ProjectFilter({
    filter,
    align = 'start',
    field = false
}: {
    filter: ReturnType<typeof useProjectFilter>
    align?: 'start' | 'end'
    field?: boolean
}) {
    const { ids, options, toggle } = filter
    const selection = ids.length ? ids : ['']
    const first = options.find((option) => option.value === ids[0])?.label ?? allProjects.label
    const extra = ids.length - 1
    const title =
        extra > 0 ? `${first} and ${extra.toLocaleString()} more ${extra === 1 ? 'project' : 'projects'}` : first
    const items = useMemo(
        () => [
            allProjects,
            ...options.map(({ value, label, path, description }) => ({
                value,
                label,
                keywords: path,
                description
            }))
        ],
        [options]
    )
    if (field)
        return (
            <Combobox
                label="Projects"
                placeholder="Find a project…"
                emptyMessage="No projects found"
                selectedValues={selection}
                title={title}
                onValueChange={toggle}
                options={items}
            />
        )
    return (
        <div className="project-filter">
            <MorphSelect
                portal
                label="Projects"
                hideLabel
                className="project-chip"
                variant="ghost"
                size="sm"
                searchable
                searchPlaceholder="Find a project…"
                panelWidth={280}
                maxTriggerWidth={176}
                active={ids.length > 0}
                align={align}
                title={title}
                selectedValues={selection}
                onValueChange={toggle}
                items={items}
            />
        </div>
    )
}
