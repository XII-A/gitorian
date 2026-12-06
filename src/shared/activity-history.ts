import { remoteConfiguration } from './provider-accounts'
import type { Repository, State } from './model'

// Coverage belongs to a source configuration, rather than just a calendar date.
export const gitConfiguration = (repository: Repository, state: Pick<State, 'settings' | 'restoreId'>) =>
    JSON.stringify([repository.path, repository.remote, repository.emails, state.restoreId, 'weekly-lines-v1'])
// Revisit the tracked history when a new acquisition format needs evidence from older requests.
export const contributionEvidenceVersion = 'linked-commits-v2'
export const contributionConfiguration = (repository: Repository, _state: Pick<State, 'settings' | 'restoreId'>) =>
    JSON.stringify([remoteConfiguration(repository), contributionEvidenceVersion])
