# Desktop verification

Follow the [skill](../SKILL.md) for setup and evidence. Pick the matching row and read only that recipe. Managed journeys run as `pnpm verify <name>`.

For layout changes, resize the affected window from a typical desktop size to its native minimum. The [main window](../../../../src/main/window-state.ts) normally stops at 1000 × 640 and the [detached reference](../../../../src/main/desktop-main.ts) at 600 × 640. Smaller work areas can limit the main window. Keep Electron's minimums intact. Check 200% zoom separately and constrain the affected panel or toolbar to exercise overflow.

| Changed entry point | Managed journeys or focused checks |
| --- | --- |
| [First launch and setup](onboarding.md) | `onboarding`, `onboarding-disclosure` |
| [Account or destination](connections.md) | `notion`, manual provider matching |
| [Folder review and tracking](repository-import.md) | Manual picker and selection, `pnpm smoke` |
| [Weekly Hub and Workspace activity](weekly-activity.md) | `activity-counts`, `activity-days`, `activity-filters`, `hub-dialog` |
| [Inspector, details and pop-out](inspecting-changes.md) | `inspector-tabs`, `line-statistics`, `pr-week`, `hub-dialog` |
| [Writing, clipboard, images and history](writing.md) | `citations`, `publishing`, `pnpm smoke:images`, `pnpm smoke:history-reader` |
| [Data and performance](database.md) | SQLite tests, `pnpm smoke:writing:release` |
| [Crash or startup recovery](crash-recovery.md) | Manual recovery, `pnpm smoke:recovery-termination` |
| [Window frame and native controls](window-chrome.md) | `window-chrome` |
| [Windows updates](app-updates.md) | `app-updates`, separate installer exercise |

For Settings, run `pnpm smoke` and open all five panels at the main window minimum and 200% zoom. Verify keyboard navigation, scroll access and focus return. Use the [folder review recipe](repository-import.md) for tracking and import.

- Change the timezone and first day in Preferences. Check that labels and controls align in Calendar and Activity. Clear the timezone and try saving, then check the toast, focus and recovery with a valid zone. Turn background refresh off and back on and check that the interval returns.
- Open Template from Preferences and from Backup. Check that the panel enters and exits like its neighbors on first open and repeated visits, including rapid reversals and reduced motion. Edit the entry template, switch tabs, return and undo and redo. Check the unsaved markers, discard confirmation and **Keep editing**. Save changes and reopen. **Done** closes clean settings.
- Export a disposable backup, cancel the picker and try an unwritable location. Confirm only a successful write reports success. Check that errors use the app’s bottom-right notification stack and leave the footer accessible. The dialog stays centered at the minimum and typical desktop sizes. Dismissing a toast should keep Settings open. Cancel replacement, try an invalid backup and retry with the exported file. Verify the restored journal after restart.

Direct smoke scripts have different evidence formats. Capture missing actions, screenshots and persistence checks yourself.
