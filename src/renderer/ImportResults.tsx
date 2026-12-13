import { FolderX } from 'lucide-react'
import type { State } from '../shared/model'

export function ImportResults({ job }: { job: State['repositoryImport'] }) {
    return (
        <div className="import-details">
            <p>Check that each folder contains a Git repository and that you can open it. Then add the folder again.</p>
            <ul className="settings-group">
                {job?.skippedItems?.map(({ path }) => (
                    <li key={path}>
                        <FolderX size={18} strokeWidth={1.75} aria-hidden="true" />
                        <div className="settings-copy">
                            <bdi>{path.split(/[\\/]/).pop()}</bdi>
                            <span className="repository-path" dir="ltr">
                                {path}
                            </span>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    )
}
