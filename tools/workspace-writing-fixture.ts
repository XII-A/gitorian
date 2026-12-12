import { sampleState } from '../tests/workspace-fixture'
import type { JournalNode } from '../src/shared/model'
import sharp from 'sharp'
import { createHash, randomFillSync } from 'node:crypto'

export async function writingFixture() {
    const week = '2026-10-12'
    const state = sampleState(week)
    state.settings.refreshMinutes = 0
    // Keep Git and provider traffic out of the typing workload.
    for (const repo of state.repositories) {
        repo.available = false
        repo.path = ''
        repo.remote = ''
    }
    state.diffs = {}
    const activityCount = Number(process.env.WRITING_ACTIVITIES_COUNT ?? 4603)
    const branchCount = Number(process.env.WRITING_BRANCHES_COUNT ?? 76)
    const branches = Array.from(
        { length: branchCount },
        (_, i) => `fixture-branch-${String(i).padStart(3, '0')}-xxxxxxxx`
    )
    state.activities = Array.from({ length: activityCount }, (_, i) => {
        const activity = state.activities[i % state.activities.length]
        return {
            ...activity,
            id: `dev-writing-${i}`,
            sha: i.toString(16).padStart(40, '0'),
            ...(activity.changeRequestId
                ? {
                      changeRequestId: `sample/pr/${i + 1}`,
                      url: `https://github.com/gitorian-example/mobile-app/pull/${i + 1}`
                  }
                : {}),
            branches: branchCount ? branches : activity.branches,
            date: i >= 600 ? '2026-09-01T12:00:00Z' : activity.date
        }
    })
    const paragraph = (text: string): JournalNode => ({
        type: 'paragraph',
        ...(text ? { content: [{ type: 'text', text }] } : {})
    })
    const words =
        'This week we improved the writing workspace and checked nested formatting while background activity refreshed and local saving preserved every change in the journal'.split(
            ' '
        )
    let offset = 0
    const prose = () => Array.from({ length: 35 }, () => words[offset++ % words.length]).join(' ')
    const content: JournalNode[] = []
    for (let section = 0; section < 10; section++) {
        content.push({
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: `Reflection section ${section}` }]
        })
        content.push(paragraph(prose()), paragraph(prose()), paragraph(prose()))
        content.push({
            type: 'toggle',
            content: [
                { type: 'toggleSummary', content: [{ type: 'text', text: `Details ${section}` }] },
                {
                    type: 'toggleContent',
                    content: [
                        paragraph(prose()),
                        {
                            type: 'bulletList',
                            content: [0, 1].map(() => ({ type: 'listItem', content: [paragraph(prose())] }))
                        }
                    ]
                }
            ]
        })
    }
    content.push(paragraph(''))
    const imageCount = Math.max(0, Math.min(10, Number(process.env.WRITING_IMAGES_COUNT ?? 0)))
    const images = []
    if (imageCount) {
        for (let index = 0; index < imageCount; index++) {
            const bytes = await sharp(randomFillSync(Buffer.alloc(1400 * 1000 * 3)), {
                raw: { width: 1400, height: 1000, channels: 3 }
            })
                .png()
                .toBuffer()
            const id = createHash('sha256').update(bytes).digest('hex')
            images.push({ id, mime: 'image/png', width: 1400, height: 1000, bytes: bytes.toString('base64') })
            content.splice(index * 6 + 1, 0, { type: 'image', attrs: { assetId: id, alt: `Large image ${index + 1}` } })
        }
    }
    state.settings.template = { type: 'doc', content }
    state.drafts = [{ ...state.drafts[0], week, body: state.settings.template, publishedEntryId: undefined }]
    state.acquisition = { 'git:sample-repo-0': { status: 'running' } }
    const entryCount = Number(process.env.WRITING_ENTRIES_COUNT ?? 1)
    state.entries = Array.from({ length: entryCount }, (_, i) => ({
        ...state.entries[0],
        id: `entry-${i}`,
        body: state.settings.template
    }))
    return { state, images, activityCount, entryCount, branchCount }
}
