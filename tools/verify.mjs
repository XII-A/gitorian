import { enforceDeadline, requireDesktopBuild, smokeEnvironment } from './smoke-environment.mjs'
import { activityEvidence } from './database-evidence.mjs'
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import {
    appendFileSync,
    copyFileSync,
    lstatSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    writeFileSync
} from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2]
const inline = process.env.GITORIAN_VERIFY_ONBOARDING_INLINE === '1'
const journeys = {
    'activity-counts': { evidence: ['actions.jsonl', 'activity-counts.png', 'summary-counter-motion.json'] },
    'activity-days': {
        evidence: [
            'actions.jsonl',
            'activity-days.png',
            'persisted-activities.json',
            'hub-previews.png',
            'workspace-previews.png',
            'hub-collapse-motion.json',
            'workspace-collapse-motion.json',
            'hub-collapsed.png',
            'workspace-collapsed.png'
        ]
    },
    'activity-filters': {
        runner: 'activity-filter',
        evidence: ['actions.jsonl', 'grouped-filters.png', 'hub-reduced-preferences.json', 'hub-overflow-geometry.json']
    },
    'app-updates': {
        evidence: [
            'actions.jsonl',
            '05-update-ready-toast.png',
            '05-minimum-update-ready-toast.png',
            '06-update-popover.png',
            '06-hub-update-popover.png',
            'writing-performance.json',
            'installer-handoff.json',
            'persisted-drafts.json'
        ]
    },
    citations: {
        evidence: [
            'palette-open.png',
            'picker.png',
            'palette-empty.png',
            'palette-motion.gif',
            'cited.png',
            'destination.png'
        ]
    },
    'hub-dialog': {
        evidence: [
            'actions.jsonl',
            'hub-before-windowed.png',
            'hub-dialog-windowed.png',
            'hub-dialog-maximized.png',
            'hub-dialog-restored.png',
            'source-hover-GitHub-light.png',
            'source-hover-GitHub-dark.png',
            'source-hover-GitLab-dark.png'
        ]
    },
    'inspector-tabs': {
        runner: 'desktop',
        evidence: [
            'doctor.json',
            'actions.json',
            'docked-dark-details.png',
            'reference-dark-details.png',
            'reference-light-related.png'
        ]
    },
    'line-statistics': {
        evidence: [
            'doctor.json',
            'actions.jsonl',
            'hub-commit-breakdown.png',
            'hub-pr-breakdown.png',
            'hub-pr-minimum.png',
            'hub-pr-zoom.png',
            'workspace-details.png',
            'selected-file-diff.png',
            'persisted-activities.json'
        ]
    },
    notion: {
        runner: 'connections',
        evidence: [
            'doctor.json',
            'actions.jsonl',
            'http-requests.json',
            'persisted-settings.json',
            'notion-01-ready.png',
            'notion-immediate-search.png',
            'notion-search-loading.png',
            'notion-loading-layouts.json',
            'notion-loading-minimum.png',
            'notion-loading-contrast.json',
            'notion-branch-skeleton-end.png',
            'notion-remote-title-result.png',
            'notion-page-link-result.png',
            'notion-07-connected.png',
            'notion-09-disconnected.png',
            'notion-provisioned.json',
            'captures.json'
        ]
    },
    onboarding: {
        runner: 'connections',
        evidence: [
            'doctor.json',
            'actions.jsonl',
            '01-first-launch.png',
            '01c-collapsed.png',
            '01e-dismiss-tooltip.png',
            'header-actions.json',
            'header-geometry.json',
            'layout.json',
            inline ? 'completion-motion.json' : 'dismiss-motion.json',
            inline ? '05-inline-setup.png' : '05-resume-popover.png',
            '09-complete-quiet-week.png',
            'preferences.json',
            'persisted-repositories.json'
        ]
    },
    'onboarding-disclosure': {
        runner: 'connections',
        evidence: ['doctor.json', 'actions.jsonl', 'disclosure-motion.json', 'disclosure.png']
    },
    'pr-week': {
        evidence: [
            'hub-boundary.png',
            'workspace-boundary.png',
            'hub-lifecycle-hover.png',
            'workspace-lifecycle-hover.png',
            'hub-all-in-week.png',
            'hub-starts-in-week-later.png',
            'workspace-starts-in-week-later.png',
            'hub-native-commit.png',
            'workspace-native-commit.png',
            'workspace-related.png',
            'reference-no-week.png'
        ]
    },
    publishing: {
        evidence: [
            'actions.jsonl',
            'published-to-notion.png',
            'updated-in-notion.png',
            'publish-failed.png',
            'persisted-entries.json',
            'http-requests.json'
        ]
    },
    'window-chrome': {
        evidence: [
            'actions.jsonl',
            '01-frame-hidden.png',
            '02-controls-revealed.png',
            '03-reduced-motion.png',
            '04-reference-frame-dark.png',
            '04-reference-frame-light.png'
        ]
    }
}
const help = `Run pnpm build once, then pnpm verify <journey>. Each journey checks the build first.
Available journeys
  ${Object.keys(journeys).join('\n  ')}
Use pnpm verify doctor to inspect the build alone.
See .agents/skills/verify-gitorian/features/README.md for the entry points.`
if (mode === '--help' || mode === '-h') {
    console.info(help)
    process.exit(0)
}
if (process.argv.length !== 3 || (mode !== 'doctor' && !Object.hasOwn(journeys, mode))) {
    console.error(help)
    process.exit(1)
}

const electron = createRequire(import.meta.url)('electron')
const runner = journeys[mode]?.runner ?? mode
const disclosureMode = mode === 'onboarding-disclosure'
const onboardingMode = mode === 'onboarding' || disclosureMode
const connectionMode = mode === 'notion'

function doctor() {
    requireDesktopBuild(root)
    const files = [
        ...readdirSync(join(root, 'out/main'))
            .filter((file) => /\.(js|ps1)$/.test(file))
            .map((file) => `out/main/${file}`),
        'out/preload/index.cjs',
        'out/renderer/index.html'
    ]
    const hashes = Object.fromEntries(
        files.map((file) => [
            file,
            createHash('sha256')
                .update(readFileSync(join(root, file)))
                .digest('hex')
        ])
    )
    if (!existsSync(electron)) throw new Error('Electron is missing; run pnpm install --frozen-lockfile')
    return {
        root,
        node: process.version,
        version: JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version,
        commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true }).trim(),
        changes: execFileSync('git', ['diff', 'HEAD', '--stat'], {
            cwd: root,
            encoding: 'utf8',
            windowsHide: true
        }).trim(),
        hashes
    }
}

if (mode === 'doctor') {
    console.info(JSON.stringify(doctor(), null, 2))
} else {
    const build = doctor()
    const evidenceRoot = join(root, '.ai-docs', 'verification')
    mkdirSync(evidenceRoot, { recursive: true })
    const output = mkdtempSync(join(evidenceRoot, `${mode}-`))
    const scratch = mkdtempSync(join(tmpdir(), 'gitorian-import-'))
    const report = {
        feature: mode,
        command: [
            onboardingMode && inline && 'GITORIAN_VERIFY_ONBOARDING_INLINE=1',
            onboardingMode &&
                process.env.GITORIAN_VERIFY_ONBOARDING_REDUCED === '1' &&
                'GITORIAN_VERIFY_ONBOARDING_REDUCED=1',
            (connectionMode || mode === 'activity-counts') &&
                process.env.GITORIAN_VERIFY_MOTION === 'stress' &&
                'GITORIAN_VERIFY_MOTION=stress',
            `pnpm verify ${mode}`
        ]
            .filter(Boolean)
            .join(' '),
        build,
        scratch,
        output,
        passed: false
    }
    const env = {
        ...smokeEnvironment(),
        GITORIAN_VERIFY_ONBOARDING: onboardingMode ? '1' : '0',
        GITORIAN_VERIFY_ONBOARDING_DISCLOSURE: disclosureMode ? '1' : '0',
        GITORIAN_VERIFY_STATE: scratch,
        GITORIAN_VERIFY_OUTPUT: output,
        GITORIAN_VERIFY_SERVICE: mode === 'notion' ? 'notion' : ''
    }
    if (mode === 'inspector-tabs') env.INSPECTOR_TABS_ONLY = '1'
    writeFileSync(join(output, 'run.json'), JSON.stringify(report, null, 2))
    console.info(`Evidence: ${output}`)
    let cleanupError
    try {
        if (mode === 'line-statistics')
            execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'tools/line-statistics-fixture.ts'], {
                cwd: root,
                env,
                windowsHide: true
            })
        if (mode === 'inspector-tabs') writeFileSync(join(output, 'doctor.json'), JSON.stringify(build, null, 2))
        // HEAD and the patch cover tracked files. Include new source files without copying unrelated UI or profiles.
        const sources = [
            'src',
            'services',
            'tools',
            'tests',
            'resources/migrations',
            'package.json',
            'pnpm-lock.yaml',
            'pnpm-workspace.yaml',
            'electron.vite.config.ts',
            'vitest.config.ts',
            'tsconfig.json',
            'netlify.toml'
        ]
        const git = (...args) =>
            execFileSync('git', [...args, '--', ...sources], {
                cwd: root,
                windowsHide: true,
                maxBuffer: 32 * 1024 * 1024
            })
        writeFileSync(join(output, 'source.patch'), git('diff', '--binary', 'HEAD'))
        for (const file of git('ls-files', '--others', '--exclude-standard', '-z').toString().split('\0')) {
            if (!/\.(?:[cm]?[jt]sx?|css|html|ps1|sql|svg)$/.test(file) || !lstatSync(join(root, file)).isFile())
                continue
            const target = join(output, 'source-files', file)
            mkdirSync(dirname(target), { recursive: true })
            copyFileSync(join(root, file), target)
        }
        if (onboardingMode) {
            const file = `${mode}-journey.mjs`
            copyFileSync(join(root, 'tools', file), join(output, file))
        }
        copyFileSync(fileURLToPath(import.meta.url), join(output, 'verify-runner.mjs'))
        copyFileSync(join(root, `tools/${runner}-smoke.mjs`), join(output, `${mode}-smoke.mjs`))
        for (const log of ['stdout.log', 'stderr.log']) writeFileSync(join(output, log), '')
        const result = await new Promise((done, reject) => {
            const child = spawn(electron, [`tools/${runner}-smoke.mjs`], {
                cwd: root,
                env,
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe']
            })
            report.pid = child.pid
            writeFileSync(join(output, 'run.json'), JSON.stringify(report, null, 2))
            child.stdout.on('data', (data) => appendFileSync(join(output, 'stdout.log'), data))
            child.stderr.on('data', (data) => appendFileSync(join(output, 'stderr.log'), data))
            enforceDeadline(child, mode === 'pr-week' ? 120_000 : 90_000, report)
            child.once('error', reject)
            child.once('close', (code, signal) => done({ code, signal }))
        })
        report.exit = result
        const summary = join(output, 'journey.json')
        const journey = existsSync(summary) ? JSON.parse(readFileSync(summary, 'utf8')) : undefined
        if (result.code !== 0 || report.timedOut || !journey?.passed) {
            const reason = journey?.error ?? (report.timedOut ? 'Timed out' : `See stderr.log in ${output}`)
            throw new Error(`Electron journey failed (${result.signal ?? result.code}). ${reason}`)
        }
        if (mode === 'activity-days') {
            const db = new DatabaseSync(join(scratch, 'profile', 'journal.sqlite'), { readOnly: true })
            try {
                const activities = activityEvidence(db)
                if (activities.length !== 132) throw new Error('Day navigation changed persisted activity')
                writeFileSync(join(output, 'persisted-activities.json'), JSON.stringify(activities, null, 2))
            } finally {
                db.close()
            }
        }
        if (mode === 'line-statistics') {
            const db = new DatabaseSync(join(scratch, 'profile', 'journal.sqlite'), { readOnly: true })
            try {
                const activities = activityEvidence(db)
                writeFileSync(join(output, 'persisted-activities.json'), JSON.stringify(activities, null, 2))
                const fixture = JSON.parse(readFileSync(join(output, 'fixture.json'), 'utf8'))
                const inspected = [
                    activities.find((activity) => activity.id === fixture.commitId),
                    activities.find(
                        (activity) => activity.kind === 'change-request' && activity.url === fixture.pull.html_url
                    )
                ]
                if (inspected.some((activity) => !activity))
                    throw new Error('Expected commit and PR metadata to persist')
                for (const activity of inspected) {
                    const stats = activity.files.map((file) => file.lineStats).filter(Boolean)
                    if (
                        !activity.filesLoaded ||
                        activity.files.some((file) => file.lineStats === undefined) ||
                        stats.reduce((sum, item) => Number(sum) + Number(item.additions), 0) !== 647 ||
                        stats.reduce((sum, item) => Number(sum) + Number(item.deletions), 0) !== 45
                    )
                        throw new Error('Persisted line statistics differ from the fixture')
                }
            } finally {
                db.close()
            }
        }
        if (mode === 'publishing') {
            const db = new DatabaseSync(join(scratch, 'profile', 'journal.sqlite'), { readOnly: true })
            try {
                const entries = db
                    .prepare("SELECT json_object('id',id,'title',title,'body',json(body)) AS json FROM entries")
                    .all()
                    .map((row) => JSON.parse(String(row.json)))
                writeFileSync(join(output, 'persisted-entries.json'), JSON.stringify(entries, null, 2))
                if (
                    entries.length !== 1 ||
                    entries[0].id !== 'fixture-entry' ||
                    !JSON.stringify(entries[0].body).includes('Followed up')
                )
                    throw new Error('Updated writing was not persisted')
            } finally {
                db.close()
            }
        }
        if (mode === 'app-updates') {
            const db = new DatabaseSync(join(scratch, 'profile', 'journal.sqlite'), { readOnly: true })
            try {
                const drafts = db
                    .prepare(
                        "SELECT json_object('id',id,'title',title,'body',json(body),'week',week,'version',version,'updatedAt',updatedAt) AS json FROM drafts"
                    )
                    .all()
                    .map((row) => JSON.parse(String(row.json)))
                writeFileSync(join(output, 'persisted-drafts.json'), JSON.stringify(drafts, null, 2))
                if (drafts.length !== 1 || !JSON.stringify(drafts).includes('Final keystroke before updating.'))
                    throw new Error('Final writing did not survive update shutdown')
            } finally {
                db.close()
            }
        }
        if (onboardingMode || connectionMode) {
            const db = new DatabaseSync(join(scratch, 'profile', 'journal.sqlite'), { readOnly: true })
            try {
                if (disclosureMode) {
                    const count = db.prepare('SELECT count(*) AS total FROM repositories').get()
                    if (count.total !== 0) throw new Error('Disclosure fixture unexpectedly imported repositories')
                } else if (onboardingMode) {
                    const repositories = db
                        .prepare(
                            "SELECT json_object('id',id,'name',name,'path',path,'remote',remote,'removed',json(CASE removed WHEN 1 THEN 'true' ELSE 'false' END)) AS json FROM repositories"
                        )
                        .all()
                        .map((row) => JSON.parse(String(row.json)))
                    writeFileSync(join(output, 'persisted-repositories.json'), JSON.stringify(repositories, null, 2))
                    if (
                        repositories.length !== 1 ||
                        repositories[0].name !== 'journal-project' ||
                        repositories[0].removed
                    )
                        throw new Error('Onboarding import was not persisted')
                    const preferences = JSON.parse(readFileSync(join(output, 'preferences.json'), 'utf8'))
                    if (
                        !Object.entries(preferences).some(
                            ([key, value]) => key.startsWith('gitorian:onboarding:v1:') && value === 'complete'
                        )
                    )
                        throw new Error('Completion preference was not retained')
                } else if (connectionMode) {
                    const row = db.prepare('SELECT settings AS json FROM journal').get()
                    const settings = JSON.parse(String(row?.json))
                    writeFileSync(join(output, 'persisted-settings.json'), JSON.stringify(settings, null, 2))
                    if (
                        'githubClientId' in settings ||
                        settings.destination?.id !== 'fixture-private-journal' ||
                        settings.destination?.kind !== 'page'
                    )
                        throw new Error('Persisted account settings differ from the authorized identity')
                }
            } finally {
                db.close()
            }
        }
        report.passed = true
    } catch (error) {
        report.error = String(error)
    } finally {
        const target = resolve(scratch)
        try {
            if (
                dirname(target) === resolve(tmpdir()) &&
                target.startsWith(resolve(tmpdir()) + sep + 'gitorian-import-')
            )
                await rm(target, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
            else cleanupError = `Refusing cleanup outside the owned scratch directory: ${target}`
        } catch (error) {
            cleanupError = String(error)
        }
        report.cleanup = { removed: !existsSync(scratch), error: cleanupError }
        report.missingEvidence = ['journey.json', ...journeys[mode].evidence].filter(
            (file) => !existsSync(join(output, file))
        )
        report.evidenceRetained = report.missingEvidence.length === 0
        report.passed &&= report.cleanup.removed && report.evidenceRetained
        report.finishedAt = new Date().toISOString()
        writeFileSync(join(output, 'run.json'), JSON.stringify(report, null, 2))
    }
    const { passed, cleanup, evidenceRetained, missingEvidence, error } = report
    console.info(
        JSON.stringify(
            {
                feature: mode,
                passed,
                cleanup,
                evidenceRetained,
                missingEvidence,
                error,
                report: join(output, 'run.json')
            },
            null,
            2
        )
    )
    process.exitCode = report.passed ? 0 : 1
}
