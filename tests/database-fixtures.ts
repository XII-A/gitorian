import type { JournalDatabase } from '../src/main/journal-database'
import { stateSchema, type State } from '../src/shared/model'

/** Use a full backup only for cross-week assertions or portable evidence. */
export async function backupState(database: JournalDatabase): Promise<State> {
    return stateSchema.parse(JSON.parse(await database.export()).state)
}

/** Seed durable edge cases through the real restore boundary. */
export async function editBackup(database: JournalDatabase, update: (state: State) => void) {
    const backup = JSON.parse(await database.export())
    update(backup.state)
    await database.restore(JSON.stringify(backup))
}
