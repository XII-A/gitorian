# Desktop verification

Follow the [skill](../SKILL.md) for setup and evidence. Pick the matching row and read only that recipe. Managed journeys run as `pnpm verify <name>`.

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

For Settings layout, open all five panels at narrow width, edit Preferences, save and reopen. Check template and backup separately. Direct smoke scripts have different evidence formats. Capture missing actions, screenshots and persistence checks yourself.
