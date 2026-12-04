import { providerName, providerRemote } from '../shared/provider-accounts'

function providerPage(url: string | undefined, kind: 'commit' | 'request') {
    if (!url) return
    const match =
        kind === 'commit'
            ? /^(https:\/\/[^?#]+?)\/(commit|-\/commit)\/[a-f\d]{7,64}$/i.exec(url)
            : /^(https:\/\/[^?#]+?)\/(pull|-\/merge_requests)\/[1-9]\d*$/.exec(url)
    if (!match) return
    const remote = providerRemote(match[1])
    if (!remote || (remote.provider === 'gitlab') !== match[2].startsWith('-/')) return
    return { remote, url }
}

export function commitDestination(
    requestUrl?: string,
    repositoryUrl?: string,
    source?: { sha?: string; url?: string }
) {
    const direct = providerPage(source?.url, 'commit')
    if (direct) return { url: direct.url, label: 'View commit on ' + providerName(direct.remote.provider) }

    const request = providerPage(requestUrl, 'request')
    const remote = request?.remote ?? providerRemote(repositoryUrl ?? '')
    if (remote && source?.sha && /^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(source.sha)) {
        const path = remote.provider === 'github' ? '/commit/' : '/-/commit/'
        return {
            url: `https://${remote.host}/${remote.path}${path}${source.sha}`,
            label: 'View commit on ' + providerName(remote.provider)
        }
    }
    if (request)
        return {
            url: request.url,
            label: request.remote.provider === 'github' ? 'View pull request on GitHub' : 'View merge request on GitLab'
        }
}
