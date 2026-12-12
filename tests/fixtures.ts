import { NotionRequests } from '../src/main/notion-request'
import type { RecoveryAdmission } from '../src/main/recovery-admission'
import { Effect, ManagedRuntime } from 'effect'
import { journalLayer } from '../src/main/journal-layer'
import { JournalService } from '../src/main/service'
import { RemoteContributions } from '../src/main/remote-contributions'
import { Notion } from '../src/main/notion'
import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { JournalDatabase } from '../src/main/journal-database'
import { remoteConfiguration } from '../src/shared/provider-accounts'
import { weekOf, type Repository } from '../src/shared/model'
import type { NotionBlock } from '../src/shared/notion-format'
const execute = promisify(execFile)
const gitAt =
    (directory: string) =>
    async (...args: string[]) =>
        (await execute('git', args, { cwd: directory, windowsHide: true })).stdout.trim()
async function removeFixture(directory: string) {
    const target = resolve(directory)
    if (dirname(target) !== resolve(tmpdir()) || !target.startsWith(resolve(tmpdir()) + sep + 'gitorian-'))
        throw new Error(`Unexpected fixture directory: ${target}`)
    await rm(target, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}
let gitTemplate: Promise<string> | undefined
let templateDirectory: string | undefined
async function createGitTemplate() {
    templateDirectory = await mkdtemp(join(tmpdir(), 'gitorian-git-template-'))
    const git = gitAt(templateDirectory)
    await git('init', '--template=', '-b', 'development')
    await git('config', 'user.name', 'Journal author')
    await git('config', 'user.email', 'first@example.com')
    await writeFile(join(templateDirectory, 'work.txt'), 'initial\n')
    await git('add', 'work.txt')
    await git('commit', '-m', 'Initial work')
    await git('branch', 'main')
    return templateDirectory
}
if (process.env.VITEST) {
    const { afterAll } = await import('vitest')
    afterAll(async () => {
        if (templateDirectory) await removeFixture(templateDirectory)
    })
}
export const patch =
    'diff --git a/a.ts b/a.ts\nindex 1111111..2222222 100644\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-old\n+new\n'
export async function journal(
    credential: { access_token: string; refresh_token?: string; expires?: number } = { access_token: 'test-token' },
    recovery?: RecoveryAdmission
) {
    const directory = await mkdtemp(join(tmpdir(), 'gitorian-test-'))
    const store = await JournalDatabase.open(join(directory, 'tracking.sqlite'))
    const remote = transport()
    const accountId = randomUUID()
    const secrets = new Map<string, string>([
        ['provider-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', JSON.stringify(credential)]
    ])
    await store.prepareProviderAccount({
        id: accountId,
        provider: 'github',
        host: 'github.com',
        userId: '42',
        username: 'me',
        emails: ['first@example.com'],
        generation: 1,
        status: 'connected',
        credentialKey: 'provider-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    })
    await store.activateProviderAccount(accountId, 1)
    await store.finishProviderAccount(accountId)
    const runtime = ManagedRuntime.make(
        journalLayer({
            recovery,
            store,
            fetcher: (...args) => remote.fetch(...args),
            vault: {
                get: (key) => secrets.get(key) ?? '',
                set: (key, value) => {
                    secrets.set(key, value)
                },
                protected: () => true
            },
            notionToken: () => Effect.succeed('test-token'),
            connections: () => ({ remote: remote.github, notion: true, protectedStorage: true })
        })
    )
    const [service, github, notion, requests] = await Promise.all([
        runtime.runPromise(JournalService),
        runtime.runPromise(RemoteContributions),
        runtime.runPromise(Notion),
        runtime.runPromise(NotionRequests)
    ])
    await store.setDestination({ kind: 'page', id: 'parent', titleProperty: 'Name', dateProperty: '' })
    return {
        directory,
        store,
        remote,
        service,
        github,
        notion,
        requests,
        close: async () => {
            await runtime.dispose()
            await store.close()
            await removeFixture(directory)
        }
    }
}
async function connectRepository(
    app: Awaited<ReturnType<typeof journal>>,
    local?: string,
    trackingStart = weekOf(new Date(), app.store.config.settings)
) {
    const repository: Repository = {
        id: randomUUID(),
        name: local ? basename(local) : 'project',
        path: local ?? '',
        remote: 'https://github.com/example/project.git',
        base: 'development',
        emails: ['first@example.com'],
        trackingStart,
        available: !!local,
        removed: false,
        branches: local ? ['development', 'main'] : [],
        remotes: [],
        branchBases: {}
    }
    await app.store.saveRepository(repository)
    const account = app.store.config.accounts[0]
    await app.store.assignProviderAccount(repository.id, remoteConfiguration(repository), {
        accountId: account.id,
        accountGeneration: account.generation,
        assignment: 'automatic'
    })
    return { ...app, repository: app.store.config.repositories[0] }
}
export async function remoteWorkspace(trackingStart?: string) {
    const app = await journal()
    try {
        return await connectRepository(app, undefined, trackingStart)
    } catch (error) {
        await app.close()
        throw error
    }
}
// Copy a pristine checkout. Only repository import scenarios need to rediscover its metadata.
async function checkout(directory: string) {
    await cp(await (gitTemplate ??= createGitTemplate()), directory, { recursive: true })
    return gitAt(directory)
}
export async function gitCheckout() {
    const directory = await mkdtemp(join(tmpdir(), 'gitorian-checkout-'))
    try {
        return { directory, git: await checkout(directory), close: () => removeFixture(directory) }
    } catch (error) {
        await removeFixture(directory)
        throw error
    }
}
export async function workspace(recovery?: RecoveryAdmission) {
    const app = await journal(undefined, recovery)
    try {
        const git = await checkout(app.directory)
        return { ...(await connectRepository(app, await realpath(app.directory))), git }
    } catch (error) {
        await app.close()
        throw error
    }
}
export function transport() {
    let githubVersion = ''
    let githubUpdatedAt = new Date().toISOString()
    let revision = 0
    const pages: {
        id: string
        url: string
        created_time: string
        properties: Record<string, unknown>
        blocks: NotionBlock[]
    }[] = []
    const requests: {
        url: string
        method: string
        body?: Record<string, unknown>
    }[] = []
    const remote = {
        pages,
        requests,
        github: false,
        token: '',
        patch,
        head: 'a'.repeat(40),
        authorDate: '2026-10-06T10:00:00Z',
        authorEmail: 'second@example.com',
        merged: false,
        mergeParents: ['b'.repeat(40), 'a'.repeat(40)],
        finalPatch: patch,
        failCreate: false,
        loseCreateResponse: false,
        failAppend: false,
        loseAppendResponse: false,
        failDiff: false,
        diffStatus: 200,
        beforeCreateReply: undefined as (() => Promise<unknown>) | undefined,
        responseFor: undefined as ((url: string, init: RequestInit) => Response | undefined) | undefined,
        beforeRequest: undefined as ((url: string) => Promise<unknown>) | undefined,
        fetch: (input: string | URL | Request, init: RequestInit = {}): Promise<Response> =>
            Promise.resolve().then(async () => {
                const url = input instanceof Request ? input.url : String(input)
                if (remote.beforeRequest) await remote.beforeRequest(url)
                const method = init.method ?? 'GET'
                const body =
                    typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
                requests.push({ url, method, body })
                const response = remote.responseFor?.(url, init)
                if (response) return response
                const json = (value: unknown) => new Response(JSON.stringify(value), { status: 200 })
                const list = (results: unknown[]) => json({ results, has_more: false, next_cursor: null })
                if (url.includes('api.github.com')) {
                    const version = JSON.stringify([
                        remote.head,
                        remote.patch,
                        remote.merged,
                        remote.finalPatch,
                        remote.mergeParents,
                        remote.authorDate,
                        remote.authorEmail
                    ])
                    if (version !== githubVersion) {
                        githubVersion = version
                        githubUpdatedAt = new Date(Date.now() + revision++).toISOString()
                    }
                    const pull = {
                        number: 1,
                        title: 'Improve work',
                        body: 'Context',
                        html_url: 'https://github.com/example/project/pull/1',
                        created_at: '2026-10-05T10:00:00Z',
                        updated_at: githubUpdatedAt,
                        merged_at: remote.merged ? '2026-10-07T10:00:00Z' : null,
                        merge_commit_sha: remote.merged ? 'c'.repeat(40) : null,
                        user: { login: 'someone-else' },
                        base: { ref: 'main', sha: 'b'.repeat(40) },
                        head: { ref: 'feature', sha: remote.head }
                    }
                    if (new Headers(init.headers).get('Accept') === 'application/vnd.github.diff') {
                        if (remote.failDiff) throw new Error('Diff connection unavailable')
                        if (remote.diffStatus !== 200)
                            return new Response(
                                JSON.stringify({
                                    message: 'Sorry, the diff exceeded the maximum number of lines.',
                                    errors: [{ resource: 'PullRequest', field: 'diff', code: 'too_large' }]
                                }),
                                { status: remote.diffStatus, statusText: 'Not Acceptable' }
                            )
                        return new Response(
                            url.includes(`/commits/${'c'.repeat(40)}`) ? remote.finalPatch : remote.patch
                        )
                    }
                    if (/\/commits\/[a-f0-9]+/.test(url))
                        return json({
                            files: [{ filename: 'a.ts', status: 'modified' }],
                            parents: remote.mergeParents.map((sha) => ({ sha }))
                        })
                    if (url.includes('/commits'))
                        return json([
                            {
                                sha: 'd'.repeat(40),
                                commit: {
                                    author: { email: remote.authorEmail, date: remote.authorDate },
                                    message: 'My contribution'
                                }
                            }
                        ])
                    if (url.includes('/reviews'))
                        return json([
                            {
                                id: 10,
                                body: 'Reviewed thoughtfully',
                                submitted_at: '2026-10-07T11:00:00Z',
                                user: { login: 'me' },
                                state: 'APPROVED',
                                html_url: 'https://github.com/example/project/pull/1#review-10'
                            }
                        ])
                    if (url.includes('/files')) return json([{ filename: 'a.ts', status: 'modified' }])
                    if (url.includes('/pulls?')) return json([pull])
                    return json(pull)
                }
                if (url.endsWith('/pages') && method === 'POST') {
                    if (remote.failCreate) return new Response('{}', { status: 400, statusText: 'Bad Request' })
                    const page = {
                        id: randomUUID(),
                        url: 'https://www.notion.so/entry',
                        created_time: new Date().toISOString(),
                        properties: body?.properties as Record<string, unknown>,
                        blocks: ((body?.children ?? []) as NotionBlock[]).map((block) => ({
                            ...block,
                            id: randomUUID()
                        }))
                    }
                    pages.push(page)
                    if (remote.beforeCreateReply) await remote.beforeCreateReply()
                    if (remote.loseCreateResponse) {
                        remote.loseCreateResponse = false
                        throw new Error('Connection lost after server commit')
                    }
                    return json(page)
                }
                if (url.includes('/data_sources/') && url.endsWith('/query')) return list(pages)
                if (url.includes('/blocks/parent/children'))
                    return list([
                        {
                            id: 'year-toggle',
                            type: 'toggle',
                            toggle: { rich_text: [{ type: 'text', text: { content: '2026' } }] },
                            has_children: true
                        }
                    ])
                if (url.includes('/blocks/year-toggle/children'))
                    return list(
                        pages.map((page) => ({ id: page.id, type: 'child_page', child_page: { title: 'Saved entry' } }))
                    )
                const id = /\/(?:blocks|pages)\/([^/?]+)/.exec(url)?.[1]
                const page = pages.find((item) => item.id === id)
                if (method === 'DELETE') {
                    const owner = pages.find((item) => item.blocks.some((block) => block.id === id))
                    if (owner) {
                        owner.blocks = owner.blocks.filter((block) => block.id !== id)
                        return json({ id, archived: true })
                    }
                }
                if (page && url.includes('/children')) {
                    if (method === 'PATCH') {
                        if (remote.failAppend) {
                            remote.failAppend = false
                            throw new Error('Append connection lost')
                        }
                        page.blocks.push(
                            ...((body?.children ?? []) as NotionBlock[]).map((block) => ({
                                ...block,
                                id: randomUUID()
                            }))
                        )
                        if (remote.loseAppendResponse) {
                            remote.loseAppendResponse = false
                            throw new Error('Append response lost after commit')
                        }
                        return list(page.blocks)
                    }
                    return list(page.blocks)
                }
                if (page) {
                    if (method === 'PATCH')
                        page.properties = { ...page.properties, ...(body?.properties as Record<string, unknown>) }
                    return json(page)
                }
                throw new Error(`Unexpected fixture request: ${method} ${url}`)
            })
    }
    return remote
}
