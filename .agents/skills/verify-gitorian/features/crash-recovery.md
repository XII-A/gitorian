# Crash recovery

Use a disposable profile. Check [report privacy, retention and recovery state](../../../../tests/incident-reports.test.ts) with `pnpm test tests/incident-reports.test.ts`.

- After an unexpected exit, cached work and writing remain available. Automatic acquisition, provider maintenance and updates stay paused across restarts. The incident toast appears once, even after copying, dismissing, reloading or reopening. A new crash gets its own notice.
- Check that the toast controls fit at minimum width. Test native clipboard confirmation, failure and retry. Copy from the toast or Technical details on startup failure. Retry is the only top-level startup action. Keep raw technical text private. Test keyboard focus on the Hub and in Workspace.
- Only **Resume automatic refresh** resumes work before refreshing. A storage stall offers **Reopen journal**, which must preserve recovery and avoid an ordinary refresh.

On Windows run `pnpm smoke:recovery-termination` for process identity, descendant cleanup and watchdog survival. Exercise sustained main, renderer and storage failures and unexpected exit. The independent native dialog offers Wait, Copy diagnostic report, Save report and Restart in recovery. Confirm Copy and Save use the same privacy-safe report. Automate only dialog responses.

Restart warns about unsaved work and attempts a checkpoint and cooperative quit before terminating owned processes. The replacement must reacquire the profile, remain in recovery and retain acknowledged writing and durable renderer recovery copies. Record [evidence and cleanup](../SKILL.md). Live recovery is Windows-specific.
