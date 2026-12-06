import { z } from 'zod'
import type { DiagnosticsBridge } from './diagnostics'
import type { AppUpdateState } from './app-updates'
import type { StateCursor, UpdateReply } from './state-updates'
import { providerAccountSchema, providerSchema } from './provider-accounts'
import { defaultDiffPreferences, diffPreferencesSchema } from './diff-preferences'

export const documentSchema: z.ZodType<JournalNode> = z.lazy(() =>
    z.object({
        type: z.string(),
        text: z.string().optional(),
        attrs: z.record(z.string(), z.unknown()).optional(),
        marks: z.array(z.object({ type: z.string(), attrs: z.record(z.string(), z.unknown()).optional() })).optional(),
        content: z.array(documentSchema).optional()
    })
)
export interface JournalNode {
    type: string
    text?: string
    attrs?: Record<string, unknown>
    marks?: { type: string; attrs?: Record<string, unknown> }[]
    content?: JournalNode[]
}
const dayOrInstant = z.union([z.iso.date(), z.iso.datetime({ offset: true })])
export const emptyDocument: JournalNode = { type: 'doc', content: [{ type: 'paragraph' }] }
export const repositorySchema = z.object({
    id: z.string(),
    name: z.string(),
    path: z.string(),
    remote: z.string(),
    accountId: z.uuid().optional(),
    providerProjectId: z.string().regex(/^\d+$/).optional(),
    accountGeneration: z.number().int().nonnegative().optional(),
    assignment: z.enum(['automatic', 'explicit']).optional(),
    base: z.string(),
    trackingStart: z.iso.date(),
    emails: z.array(z.string()),
    available: z.boolean(),
    removed: z.boolean(),
    branchBases: z.record(z.string(), z.string()),
    branches: z.array(z.string()).default([]),
    remotes: z.array(z.string()).optional()
})
export const changeCategories = ['Runtime', 'Tests', 'Evals', 'Docs', 'Other'] as const
const count = z.number().int().nonnegative()
const weeklyChangeSummarySchema = z.object({
    categories: z.partialRecord(
        z.enum(changeCategories),
        z.object({ additions: count, deletions: count, files: count })
    ),
    binaryFiles: count,
    excludedFiles: count,
    excludedAdditions: count,
    excludedDeletions: count
})
export type WeeklyChangeSummary = z.infer<typeof weeklyChangeSummarySchema>
export const activitySchema = z.object({
    id: z.string(),
    repositoryId: z.string(),
    kind: z.enum(['commit', 'change-request', 'review', 'opened', 'merged']),
    contextOnly: z.boolean().optional(),
    title: z.string(),
    date: dayOrInstant,
    author: z.string(),
    branches: z.array(z.string()),
    sha: z.string().optional(),
    changeRequestId: z.string().optional(),
    changeRequest: z
        .object({
            status: z.enum(['open', 'draft', 'closed', 'merged']).optional(),
            openedAt: z.string(),
            commitDates: z.array(z.string()),
            closedAt: z.string().optional(),
            mergedAt: z.string().optional()
        })
        .optional(),
    url: z.string().optional(),
    description: z.string(),
    files: z.array(
        z.object({
            name: z.string(),
            status: z.string(),
            previousName: z.string().optional(),
            lineStats: z
                .object({ additions: z.number().int().nonnegative(), deletions: z.number().int().nonnegative() })
                .nullable()
                .optional()
        })
    ),
    revision: z.string().optional(),
    diffRevision: z.string().optional(),
    base: z.string().optional(),
    head: z.string().optional(),
    fingerprint: z.string().optional(),
    integrationSha: z.string().optional(),
    sourceVersion: z.string().optional(),
    revisionSource: z
        .object({
            base: z.string(),
            head: z.string(),
            mergedAt: z.string().nullable(),
            integrationSha: z.string().nullable()
        })
        .optional(),
    localQualified: z.boolean().optional(),
    previousSource: z.boolean().optional(),
    remoteSource: z
        .object({
            provider: providerSchema,
            host: z.string(),
            path: z.string(),
            projectId: z.string().optional(),
            number: z.number().int().positive().optional(),
            eventId: z.string(),
            configuration: z.string(),
            accountId: z.string().optional(),
            sessionGeneration: z.number().optional()
        })
        .optional(),
    weeklyChangeSummary: weeklyChangeSummarySchema.optional(),
    filesLoaded: z.boolean().optional(),
    disposition: z.enum(['inbox', 'deferred', 'dismissed']),
    deferUntil: z.string().optional(),
    reason: z.string().optional(),
    explicit: z.boolean(),
    deletedBranches: z.array(z.string())
})
export const selectionSchema = z.object({ activityId: z.string(), revision: z.string().optional() })
export const draftSchema = z.object({
    id: z.string(),
    version: z.number().int().positive().default(1),
    week: z.iso.date(),
    title: z.string(),
    body: documentSchema,
    selections: z.array(selectionSchema),
    updatedAt: z.iso.datetime({ offset: true }),
    publishedEntryId: z.string().optional()
})
export const entrySchema = z.object({
    id: z.string(),
    title: z.string(),
    date: dayOrInstant,
    url: z.string(),
    body: documentSchema,
    refreshedAt: z.iso.datetime({ offset: true })
})
export const destinationSchema = z.object({
    kind: z.enum(['page', 'database']),
    id: z.string(),
    titleProperty: z.string(),
    dateProperty: z.string(),
    title: z.string().optional(),
    url: z.string().optional(),
    icon: z.string().optional(),
    credentialSlot: z.enum(['a', 'b']).optional()
})
export const stateSchema = z.object({
    version: z.literal(1),
    restoreId: z.string().optional(),
    repositories: z.array(repositorySchema),
    accounts: z.array(providerAccountSchema.omit({ credentialKey: true })).default([]),
    activities: z.array(activitySchema),
    drafts: z.array(draftSchema),
    entries: z.array(entrySchema),
    coverage: z.array(z.object({ activityId: z.string(), revision: z.string().optional(), entryId: z.string() })),
    revisions: z.array(
        z.object({
            id: z.string(),
            activityId: z.string(),
            base: z.string(),
            head: z.string(),
            fingerprint: z.string().optional(),
            diff: z.string()
        })
    ),
    diffs: z.record(z.string(), z.string()),
    saves: z.array(
        z.object({
            id: z.string(),
            draftId: z.string(),
            status: z.enum(['pending', 'unknown', 'failed', 'confirmed']),
            marker: z.string(),
            title: z.string(),
            body: documentSchema,
            selections: z.array(selectionSchema),
            destination: destinationSchema,
            createdAt: z.string(),
            week: z.string().optional(),
            entryId: z.string().optional(),
            replacedBlockIds: z.array(z.string()).optional(),
            updateExisting: z.boolean().optional(),
            error: z.string().optional(),
            imageUploads: z
                .record(z.string(), z.object({ id: z.string(), expiresAt: z.string().nullable() }))
                .optional()
        })
    ),
    settings: z.object({
        diff: diffPreferencesSchema.default(() => ({ ...defaultDiffPreferences })),
        weekStart: z.number().int().min(0).max(6),
        timezone: z.string(),
        refreshMinutes: z.number().min(0).max(1440),
        template: documentSchema,
        destination: destinationSchema.optional(),
        layout: z.object({
            order: z.array(z.enum(['activity', 'details', 'draft'])),
            hidden: z.array(z.string()),
            sizes: z.record(z.string(), z.number())
        })
    }),
    lastRefreshed: z.string().optional(),
    lastRefreshAttempt: z.string().optional(),
    refreshError: z.string().optional(),
    snapshotVersion: z.number().optional(),
    activityPage: z
        .object({
            since: z.string(),
            until: z.string(),
            publishedEntryId: z.string().optional(),
            next: z.object({ instant: z.number(), id: z.string() }).optional()
        })
        .optional(),
    transportPauses: z.record(z.string(), z.number()).optional(),
    acquisition: z
        .record(
            z.string(),
            z.object({
                status: z.enum(['idle', 'running', 'paused', 'error', 'cancelled']),
                lastSuccess: z.string().optional(),
                lastProgressAt: z.number().optional(),
                error: z.string().optional(),
                retryAt: z.string().optional(),
                pauseReason: z.enum(['queue', 'allowance', 'provider', 'connection', 'folder']).optional(),
                since: z.string().optional(),
                historySince: z.string().optional(),
                historyTimezone: z.string().optional(),
                historyProjection: z
                    .object({ since: z.string(), timezone: z.string(), after: z.string().optional() })
                    .optional(),
                windowEnd: z.string().optional(),
                page: z.number().optional(),
                versions: z.record(z.string(), z.string()).optional(),
                incomplete: z.record(z.string(), z.string()).optional(),
                pending: z.object({ key: z.string(), pages: z.record(z.string(), z.unknown()) }).optional(),
                refs: z.record(z.string(), z.string()).optional(),
                configuration: z.string().optional(),
                offset: z.number().optional(),
                excludedTips: z.array(z.string()).optional(),
                gitCursor: z
                    .object({
                        phase: z.enum(['body', 'membership']),
                        offset: z.number(),
                        group: z.number(),
                        alias: z.number()
                    })
                    .optional()
            })
        )
        .optional(),
    repositoryImport: z
        .object({
            id: z.string().optional(),
            skipped: z.number().optional(),
            skippedItems: z.array(z.object({ path: z.string(), reason: z.string() })).optional(),
            status: z.enum(['running', 'done', 'error', 'cancelled']),
            completed: z.number(),
            total: z.number(),
            message: z.string().optional()
        })
        .optional()
})
export type State = z.infer<typeof stateSchema>
export type Repository = z.infer<typeof repositorySchema>
export type Activity = z.infer<typeof activitySchema>
export type Draft = z.infer<typeof draftSchema>
export type Selection = z.infer<typeof selectionSchema>
export type Entry = z.infer<typeof entrySchema>
export type Destination = z.infer<typeof destinationSchema>
export const defaultLayout: State['settings']['layout'] = {
    order: ['activity', 'draft', 'details'],
    hidden: [],
    sizes: { activity: 24, draft: 46, details: 30 }
}
export function initialState(): State {
    return {
        version: 1,
        repositories: [],
        accounts: [],
        activities: [],
        drafts: [],
        entries: [],
        coverage: [],
        revisions: [],
        diffs: {},
        saves: [],
        settings: {
            diff: { ...defaultDiffPreferences },
            weekStart: 1,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            refreshMinutes: 10,
            template: emptyDocument,
            layout: structuredClone(defaultLayout)
        }
    }
}
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
export function localDate(date: Date, timezone: string): string {
    let formatter = dateFormatters.get(timezone)
    if (!formatter) {
        formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        })
        if (dateFormatters.size >= 16) dateFormatters.delete(dateFormatters.keys().next().value!)
        dateFormatters.set(timezone, formatter)
    }
    const parts = formatter.formatToParts(date)
    const get = (type: string) => parts.find((part) => part.type === type)!.value
    return `${get('year')}-${get('month')}-${get('day')}`
}
export function weekOf(date: Date, settings: Pick<State['settings'], 'timezone' | 'weekStart'>): string {
    const day = new Date(`${localDate(date, settings.timezone)}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() - settings.weekStart + 7) % 7))
    return day.toISOString().slice(0, 10)
}
export function shiftWeek(week: string, direction: number): string {
    const day = new Date(`${week}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() + direction * 7)
    return day.toISOString().slice(0, 10)
}
export function coveredEntries(state: State, activity: Activity): Entry[] {
    const ids = state.coverage
        .filter(
            (link) =>
                link.activityId === activity.id &&
                (activity.kind !== 'change-request' ||
                    (activity.revision !== undefined && link.revision === activity.revision))
        )
        .map((link) => link.entryId)
    return state.entries.filter((entry) => ids.includes(entry.id))
}
export function inbox(state: State, week: string): Activity[] {
    const end = shiftWeek(week, 1)
    return state.activities.filter((activity) => {
        if (activity.contextOnly) return false
        const repository = state.repositories.find((item) => item.id === activity.repositoryId)
        if (!repository || activity.disposition === 'dismissed' || coveredEntries(state, activity).length) return false
        if (
            activity.kind === 'commit' &&
            state.activities.some(
                (item) => item.integrationSha === activity.sha && item.repositoryId === activity.repositoryId
            )
        )
            return false
        if (activity.disposition === 'deferred') return !!activity.deferUntil && activity.deferUntil <= week
        const date = localDate(new Date(activity.date), state.settings.timezone)
        if (
            activity.kind === 'commit' &&
            !activity.explicit &&
            !repository.emails.some((email) => email.toLowerCase() === activity.author.toLowerCase())
        )
            return false
        return date < end && (activity.explicit || date >= repository.trackingStart)
    })
}
export const inspectorTabSchema = z.enum(['details', 'diff', 'related'])
export type InspectorTab = z.infer<typeof inspectorTabSchema>

export const commandSchema = z.discriminatedUnion('type', [
    z.object({
        type: z.literal('view'),
        view: z.object({
            since: z.iso.date(),
            until: z.iso.date(),
            activityId: z.string().optional(),
            entryId: z.string().optional(),
            cursor: z.object({ instant: z.number().int(), id: z.string() }).optional(),
            limit: z.number().int().min(1).max(2000).optional()
        })
    }),
    z.object({ type: z.literal('state') }),
    z.object({
        type: z.literal('entryHistory'),
        query: z.string().max(2000),
        cursor: z.object({ date: dayOrInstant, id: z.string() }).optional()
    }),
    z.object({ type: z.literal('loadWeek'), since: z.iso.date() }),
    z.object({ type: z.literal('addRepository') }),
    z.object({ type: z.literal('addRepositories') }),
    z.object({ type: z.literal('importRepositories'), scanId: z.string(), paths: z.array(z.string()).min(1) }),
    z.object({ type: z.literal('repository'), repository: repositorySchema }),
    z.object({ type: z.literal('relocate'), id: z.string() }),
    z.object({ type: z.literal('repositoryTracking'), id: z.string(), tracked: z.boolean() }),
    z.object({
        type: z.literal('refresh'),
        since: z.iso.date().optional(),
        repositoryId: z.string().optional(),
        source: z.enum(['git', 'remote', 'notion']).optional()
    }),
    z.object({ type: z.literal('backfill'), repositoryId: z.string(), since: z.iso.date() }),
    z.object({
        type: z.literal('stopWork'),
        source: z.enum(['git', 'remote', 'repositories']),
        repositoryId: z.string().optional()
    }),
    z.object({
        type: z.literal('history'),
        repositoryId: z.string(),
        branch: z.string(),
        view: z.enum(['introduced', 'history']),
        author: z.union([z.string(), z.array(z.string())]),
        since: z.string()
    }),
    z.object({
        type: z.literal('details'),
        activityId: z.string(),
        content: z.enum(['files', 'diff']).optional(),
        cachedOnly: z.boolean().optional()
    }),
    z.object({ type: z.literal('newDraft'), week: z.string() }),
    z.object({ type: z.literal('draft'), draft: draftSchema }),
    z.object({ type: z.literal('select'), draftId: z.string(), activityId: z.string(), included: z.boolean() }),
    z.object({
        type: z.literal('disposition'),
        activityId: z.string(),
        disposition: z.enum(['inbox', 'deferred', 'dismissed']),
        until: z.string().optional(),
        reason: z.string().optional()
    }),
    z.object({
        type: z.literal('settings'),
        settings: stateSchema.shape.settings.omit({ destination: true, diff: true })
    }),
    z.object({ type: z.literal('diffPreferences'), preferences: diffPreferencesSchema.partial() }),
    z.object({ type: z.literal('publish'), draftId: z.string() }),
    z.object({ type: z.literal('reconcile'), saveId: z.string() }),
    z.object({ type: z.literal('coverage'), activityId: z.string(), entryId: z.string(), linked: z.boolean() }),
    z.object({ type: z.literal('notionStart') }),
    z.object({ type: z.literal('notionPoll') }),
    z.object({ type: z.literal('notionCancel') }),
    z.object({
        type: z.literal('notionPages'),
        requestId: z.string().min(1).max(100),
        query: z.string().trim().max(2000).optional(),
        parentId: z.string().min(1).max(256).optional()
    }),
    z.object({ type: z.literal('notionChoose') }),
    z.object({ type: z.literal('notionDestination') }),
    z.object({
        type: z.literal('notionConfirm'),
        selection: z.discriminatedUnion('kind', [
            z.object({ kind: z.literal('existing'), pageId: z.string().min(1) }),
            z.object({ kind: z.literal('new'), title: z.string().trim().min(1).max(200) })
        ])
    }),
    z.object({ type: z.literal('connectionProfiles') }),
    z.object({ type: z.literal('providerBegin'), provider: providerSchema, accountId: z.uuid().optional() }),
    z.object({ type: z.literal('providerPoll'), attemptId: z.uuid() }),
    z.object({ type: z.literal('providerCancel'), attemptId: z.uuid() }),
    z.object({ type: z.literal('providerDisconnect'), accountId: z.uuid() }),
    z.object({
        type: z.literal('providerAssign'),
        repositoryId: z.string(),
        accountId: z.uuid().optional(),
        automatic: z.boolean().optional()
    }),
    z.object({ type: z.literal('refreshConnectionProfile'), service: z.literal('notion') }),
    z.object({ type: z.literal('disconnect'), service: z.literal('notion') }),
    z.object({ type: z.literal('export') }),
    z.object({ type: z.literal('import') }),
    z.object({ type: z.literal('open'), url: z.url() }),
    z.object({
        type: z.literal('popout'),
        kind: z.enum(['entry', 'activity']),
        id: z.string(),
        tab: inspectorTabSchema.optional()
    })
])
export type Command = z.infer<typeof commandSchema>
export type ConnectionService = 'notion'
export type ConnectionProfiles = Partial<Record<ConnectionService, ConnectionProfile>>
export interface ConnectionProfile {
    name: string
    avatarUrl?: string
}
export type NotionDiscoveryProgress =
    | { stage: 'discovering'; found: number }
    | { stage: 'grouping'; completed: number; total: number }
    | { stage: 'waiting'; found: number; retryAt: number }

export interface NotionDiscoveryEvent {
    requestId: string
    progress: NotionDiscoveryProgress
}

export interface NotionPage {
    kind: 'page' | 'data_source'
    id: string
    title: string
    url: string
    icon?: string
    parentId?: string
}
export interface EntrySummary {
    id: string
    title: string
    date: string
    excerpt: string
}
/** History reads current local writing or a retained publication snapshot. */
export interface HistoryEntry extends EntrySummary {
    body: JournalNode
    week?: string
    url?: string
}
export interface EntryPage {
    items: EntrySummary[]
    next?: { date: string; id: string }
}
export interface Reply {
    entryPage?: EntryPage
    draftSaved?: { id: string; version: number }
    repositoryScan?: {
        incomplete?: string
        id: string
        folder: string
        repositories: { path: string; name: string; relativePath: string; status: 'new' | 'tracked' | 'stopped' }[]
        unreadable: string[]
    }
    connectionProfiles?: ConnectionProfiles
    state: State
    diff?: string
    activityIds?: string[]
    device?: { code: string; url: string; interval: number }
    providerAttempt?: { id: string; code: string; url: string; interval: number }
    devicePending?: { interval: number }
    notionAuthorization?: { url: string; interval: number }
    notionPending?: { interval: number }
    notionPages?: NotionPage[]
    connections: { remote: boolean; notion: boolean; protectedStorage: boolean }
    message?: string
    detailError?: string
}
export interface SpellingContext {
    id: number
    x: number
    y: number
    word: string
    suggestions: string[]
    editable: boolean
    enabled: boolean
}
export interface DesktopBridge {
    diagnostics?: DiagnosticsBridge
    spelling?: {
        onContext: (listener: (context: SpellingContext) => void) => () => void
        act: (id: number, action: 'replace' | 'learn' | 'toggle', word?: string) => Promise<void>
    }
    readEntry: (id: string, restoreId?: string) => Promise<HistoryEntry | undefined>
    clipboard?: (action: 'cut' | 'copy' | 'paste') => Promise<void>
    writeClipboardText: (text: string) => Promise<void>
    appUpdates?: {
        state: () => Promise<AppUpdateState>
        install: () => Promise<AppUpdateState>
        onState: (listener: (state: AppUpdateState) => void) => () => void
    }
    images?: {
        choose: (restoreId?: string) => Promise<string[]>
        import: (bytes: Uint8Array, restoreId?: string) => Promise<string>
        save: (id: string) => Promise<void>
    }
    windowControls?: {
        action: (
            action: 'state' | 'minimize' | 'toggleMaximize' | 'close'
        ) => Promise<{ maximized: boolean } | undefined>
        onState: (listener: (state: { maximized: boolean }) => void) => () => void
        onHover: (listener: (hovered: boolean) => void) => () => void
        setHoverExclusion: (bounds: { x: number; y: number; width: number; height: number } | null) => void
    }
    invoke: (command: Command) => Promise<Reply>
    updates?: (command: Command, base?: StateCursor) => Promise<UpdateReply>
    onNotionDiscoveryProgress?: (listener: (event: NotionDiscoveryEvent) => void) => () => void
    onRepositoryImportProgress?: (listener: (progress: RepositoryImportProgress) => void) => () => void
}
export type RepositoryImportProgress =
    | { stage: 'selecting' }
    | { stage: 'discovering'; scanned: number; found: number }
    | { stage: 'processing'; completed: number; total: number }
