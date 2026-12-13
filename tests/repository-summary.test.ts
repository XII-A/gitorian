import { expect, it } from 'vitest'
import { hubActivity, hubRepository, largeHubFixture } from './hub-fixtures'
import { summarizeRepositoryActivity } from '../src/renderer/repository-markers'
import { projectOptions } from '../src/renderer/project-options'
it('keeps the complete identity map while bounding chart categories and preserving totals', () => {
    const fixture = largeHubFixture()
    const summary = summarizeRepositoryActivity(fixture.repositories, fixture.activities)
    expect(summary.entries).toHaveLength(256)
    expect(summary.chart).toHaveLength(7)
    expect(summary.chart.reduce((sum, row) => sum + row.value, 0)).toBe(1024)
    expect(summary.chart.slice(0, 6).every((row) => row.value === 4)).toBe(true)
    expect(summary.chart.at(-1)).toMatchObject({ label: 'Other (250)', value: 1000 })
    expect(summary.entries.filter((row) => row.group === 'repository-other')).toHaveLength(250)
})
it('disambiguates equal names with their repository location', () => {
    const summary = summarizeRepositoryActivity(
        [hubRepository(0, { name: 'api' }), hubRepository(1, { name: 'api' })],
        [hubActivity(0), hubActivity(1, { repositoryId: 'repo-1' })]
    )
    const duplicates = summary.entries.filter((row) => row.name === 'api')
    expect(duplicates).toHaveLength(2)
    expect(new Set(duplicates.map((row) => row.label)).size).toBe(2)
    expect(summary.chart.reduce((sum, row) => sum + row.value, 0)).toBe(summary.total)
})
it('distinguishes worktrees, the reset choice and unnamed repositories in the picker', () => {
    const choices = projectOptions([
        hubRepository(0, { name: 'api', path: 'C:/work/production/api' }),
        hubRepository(1, { name: 'api', path: 'C:/work/staging/api' }),
        hubRepository(2, { name: 'All projects', path: 'C:/services/All projects' }),
        hubRepository(3, { name: '', path: '' }),
        hubRepository(4, { name: '   ', path: '' }),
        hubRepository(5, { name: 'paused-migration', removed: true }),
        hubRepository(6, { name: 'offline-archive', available: false })
    ])
    expect(choices.slice(0, 2).map((choice) => choice.label)).toEqual(['production / api', 'staging / api'])
    expect(choices.find((choice) => choice.name === 'All projects')?.label).toBe('services / All projects')
    const unnamed = choices.filter((choice) => choice.name === 'Unnamed repository')
    expect(unnamed).toHaveLength(2)
    expect(new Set(unnamed.map((choice) => choice.label)).size).toBe(2)
    expect(choices.some((choice) => choice.name === 'paused-migration')).toBe(false)
    expect(choices.find((choice) => choice.name === 'offline-archive')).toBeDefined()
})
it('can qualify names across tracked and stopped repositories in settings', () => {
    const repos = [
        hubRepository(0, { name: 'api', path: 'C:/work/production/api' }),
        hubRepository(1, { name: 'api', path: 'C:/work/staging/api', removed: true })
    ]
    expect(projectOptions(repos).map((option) => option.label)).toEqual(['api'])
    expect(projectOptions(repos, { includeStopped: true }).map((option) => option.label)).toEqual([
        'production / api',
        'staging / api'
    ])
})
