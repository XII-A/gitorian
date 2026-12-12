import { app } from 'electron'

// Let the desktop flush pending writes and stop its recovery watchdog. Electron ignores
// process.exitCode on app.quit(), so report a failed assertion after before-quit completes.
export function finishSmoke(passed) {
    if (!passed) app.once('will-quit', () => app.exit(1))
    app.quit()
}
