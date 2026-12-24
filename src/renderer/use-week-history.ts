import { useEffect, useRef } from 'react'
import type { Command, Reply, State } from '../shared/model'
import { gitConfiguration, contributionConfiguration } from '../shared/activity-history'

function weekSources(state: State, since: string) {
    return state.repositories.flatMap((repository) => {
        if (repository.removed) return []
        const sources = ['git']
        if (repository.accountId) sources.push('remote')
        return sources.map((source) => {
            const status = state.acquisition?.[`${source}:${repository.id}`]
            const configuration =
                source === 'git' ? gitConfiguration(repository, state) : contributionConfiguration(repository, state)
            const missing =
                !status?.historySince ||
                status.historySince > since ||
                status.historyTimezone !== state.settings.timezone ||
                status.configuration !== configuration
            return { status, missing }
        })
    })
}

/** An empty projection can precede the page reply or a repository's first successful read. */
export function emptyWeekStatus(state: State, since: string) {
    const sources = weekSources(state, since)
    if (!sources.length) return 'unconnected'
    if (state.activityPage?.since !== since || state.activityPage.next) return 'loading'
    if (sources.some(({ status }) => status && (status.error || !['idle', 'running'].includes(status.status))))
        return 'incomplete'
    if (sources.some(({ status }) => status?.status === 'running' || status?.windowEnd)) return 'loading'
    return sources.some(({ missing }) => missing) ? 'incomplete' : 'quiet'
}

/** Navigation reads the cache immediately and acquires missing coverage silently. */
export function useWeekHistory(
    state: State,
    run: (command: Command) => Promise<Reply | undefined>,
    since: string,
    disabled = false
) {
    const latest = useRef(state)
    latest.current = state
    const repositories = JSON.stringify(
        state.repositories
            .filter((repository) => !repository.removed)
            .map((repository) => [
                repository.id,
                repository.path,
                repository.remote,
                repository.emails,
                repository.accountId
            ])
    )
    const accounts = JSON.stringify(state.accounts.map((a) => [a.id, a.generation, a.status]))
    const timezone = state.settings.timezone
    useEffect(() => {
        if (disabled) return
        const until = new Date(Date.parse(since) + 6 * 86400000).toISOString().slice(0, 10)
        void run({ type: 'view', view: { since, until } }).then(() => {
            if (weekSources(latest.current, since).some(({ missing }) => missing)) void run({ type: 'loadWeek', since })
        })
    }, [run, since, repositories, accounts, timezone, disabled])
    const next = state.activityPage?.since === since ? state.activityPage.next : undefined
    const nextId = next?.id,
        nextInstant = next?.instant
    useEffect(() => {
        if (!disabled && nextId && nextInstant !== undefined)
            void run({
                type: 'view',
                view: { since, until: state.activityPage!.until, cursor: { id: nextId, instant: nextInstant } }
            })
    }, [disabled, nextId, nextInstant, run, since, state.activityPage?.until])
    return (
        !disabled &&
        (!!next ||
            weekSources(state, since).some(
                ({ missing, status }) =>
                    missing && (status?.status === 'running' || (status?.status === 'idle' && !!status.windowEnd))
            ))
    )
}
