import { describe, expect, it } from 'vitest'
import { commitDestination } from '../src/renderer/pr-week-destination'

const sha = 'b71d6a4783ef021de21c934658b1b861f1abd662'
const github = 'https://github.com/team/project'
const gitlab = 'https://gitlab.com/team/subgroup/project'

describe('lifecycle commit destinations', () => {
    it('uses a recorded provider commit link even without a full SHA', () => {
        const url = gitlab + '/-/commit/b71d6a4'
        expect(commitDestination(undefined, undefined, { url })?.url).toBe(url)
    })
    it('derives provider commit paths from request URLs and repository remotes', () => {
        expect(commitDestination(github + '/pull/42', undefined, { sha })?.url).toBe(github + '/commit/' + sha)
        expect(commitDestination(undefined, 'git@gitlab.com:team/subgroup/project.git', { sha })?.url).toBe(
            gitlab + '/-/commit/' + sha
        )
    })
    it('uses the request for dates or incomplete identifiers', () => {
        const url = gitlab + '/-/merge_requests/42'
        for (const source of [undefined, { sha: 'b71d6a4' }, { url: github + '/issues/2' }]) {
            expect(commitDestination(url, undefined, source)).toEqual({ url, label: 'View merge request on GitLab' })
        }
    })
    it.each([
        'https://github.com.evil.test/team/project/pull/1',
        'javascript:alert(1)',
        github + '/../pull/1',
        gitlab + '/pull/1',
        github + '/issues/1'
    ])('rejects untrusted or unrecognized request URLs: %s', (url) => {
        expect(commitDestination(url, undefined, { sha, url })).toBeUndefined()
    })
})
