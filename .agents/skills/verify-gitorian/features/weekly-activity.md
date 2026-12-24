# Weekly activity

Exercise both Weekly Hub and Workspace when behavior is shared. The week picker, Refresh activity and Activity sources are separate entry points.

## Choose a journey

- `pnpm verify activity-counts` imports two commits, adds eight and refreshes. Check the animated total, five-row preview and stable weekly summary.
- `pnpm verify activity-days` uses real Git history with 120 Monday, five Tuesday and seven Sunday commits. Check five-row previews, reversible Show more and Show fewer, hover while expanding, collapse from the trailing button and keyboard focus. Select Sunday, empty Thursday, then All days. Counts should read 7, 0 and 132 without changing the weekly total. Verify persisted activities after exit.
- `pnpm verify activity-filters` exercises the shared strip, scrolling, project search and the pinned Hub controls. See the filter checks below.
- `pnpm verify hub-dialog` covers the repository chart and [details](inspecting-changes.md). Check exact activity counts across four repositories, duplicate names, tiny shares and the Other group. Preview dims unrelated rows, keeping keyboard focus legible. Other supports preview only.
- `pnpm verify citations` covers the palette. Scroll past one viewport, then use arrows, Home and End. The highlighted result must stay fully visible while search keeps focus.
- `pnpm smoke:week-history` covers Hub navigation. Refresh an empty current week, check the empty notification, choose **2 weeks ago** and apply. Expect five fixture activities. Repeat manually from Workspace. Check date-range caps across a month boundary, selected-week persistence and warm navigation without refetching covered history.

## Quiet weeks

With a tracked repository and a fully loaded empty week, check **A quiet week in Git**, one date selector and one writing action. The summary, timeline, filters, chart and repository sidebar should be absent. Check the pencil tip, rings and page edges in both themes, at the native minimum and at 200% zoom. With reduced motion, hover and press should leave the illustration still.

Click the journal, write a sentence, wait for the save acknowledgement and return to Hub. Check the excerpt and **Continue** after reload. Use Enter on the writing action to reopen the same draft. A published week should offer **Open**. Check loading and failed sources separately. Return to a populated week and filter to zero results. The controls and **Show all activity** should remain available.

## Filters and scrolling

Click a day bar, waffle cell or legend item twice to filter and reset. Repeat with arrows and Enter or Space. Verify counts for kind, search, Day and multiple Projects, including duplicate names. Clear search and reset to All projects. Open weekly line totals by keyboard. Review exclusions, unavailable counts and partial coverage separately from per-file totals.

Check constrained filter strips, 200% zoom and reduced motion. Keep chips on one row, overflow arrows only where needed and the selected chip visible. Tab should scroll the strip without moving the overview. Both groups dock together. Verify centered placement, row clearance, sticky day labels and the overflow fallback. Keep the header sky stable across scroll and return.

Hold Projects open while toggling items. Search and popup stay fixed. Scrolling the option list or clamping a shorter timeline must keep the picker open. Move the page up to 20px, then farther. It closes only past the threshold. Check the closing surface tracks its chip through scrolling, compaction and rapid reopening, with no label jump. For exact motion and geometry bounds see [the harness](../../../../tools/activity-filter-smoke.mjs).

For virtualization, use a busy week spanning several days. Expand, resize, zoom and reorder records. Confirm bounded mounted rows, Tab into offscreen items, Enter on the correct activity, stable focus by ID and accurate hover geometry after scrolling.

## Failures and recovery

- Move a disposable repository. Refresh and check **Folder not found**, the saved path and Locate folder. Cancel, restore the original path, then locate a moved checkout. Confirm the canonical path persists and remote collection stays available. Existing folders with Git failures should report an error.
- Stop refresh for one source, reopen and resume. Inspect a scheduled wait by keyboard. Waits and stopped sources alone stay quiet. One unresolved error gets one notification across retries. After recovery a new error can notify again. Check Escape restores focus and Choose account opens Repositories.
- Cancel a Stop tracking hold by releasing early or pressing Escape. Complete the hold, verify removal from active sources, then test Undo and resumption from Settings and [folder import](repository-import.md). Verify saved history survives.
- Reject a foreground command and retry twice. Check one actionable message, pending feedback and recovery of the original view. Background polls stay silent. For startup or storage quarantine follow [recovery](crash-recovery.md).

Use the acquisition, Git, refresh-history, week-history and HTTP tests for cursors, quotas, cancellation, fair progress, interrupted batches and retries. Keep the timezone and ref-change cases on real Git fixtures.
