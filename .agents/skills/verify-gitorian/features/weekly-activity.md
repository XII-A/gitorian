# Weekly activity

Review the selected week's work, load older history, and recover failed sources without hiding healthy repositories.

## Chart filters and shortcuts

In a populated week, click a day bar twice and confirm the day chip and rows filter then reset. Repeat with a repository legend button and a waffle cell. Use arrows and Enter or Space to select a chart category by keyboard. Check the Hub entry action against an untouched week, saved writing and a publication. Open the palette and compare shortcut badges with the resulting actions. Try Alt+Left and Alt+Right with and without editor focus, F5 to refresh, Ctrl+, for Settings and Ctrl+\ for Workspace focus. Use Command in place of Ctrl on macOS. Hover Refresh and Focus to check the bottom tooltip and pill.

Run `pnpm verify citations` for Hub command palette scrolling. With more results than fit, open Ctrl/Cmd+K, use Down Arrow to reach the last result, then use Home and End. Check that each selected row is fully visible outside the scroll fades and that focus stays in search.

## Dreamwalk

After building and running `pnpm verify doctor`, run `pnpm verify dreamwalk`. The disposable journal has 23 activities across seven days, then an empty week. Keep Electron in the foreground for pointer capture. Review the day, message, changes, projection, train, controls and narrow captures. Require a passing journey, exit zero and removal of the scratch profile.

- Choose **Explore in 3D** on the Hub. Click once and move the mouse without dragging. Turn with the arrow keys or tilt with Page Up and Page Down. Use WASD and Shift to walk and run. Walk through the forward gate with unread records still on Monday. It should lead straight to Tuesday. Check the different floors, architecture and objects on all seven days using 1–7 or the pause menu.
- Aim at an object. E picks it up and puts it back. A and D change records in a group. F turns it over to show changed files and, for commits, a patch excerpt when available. Use the wheel or Up and Down for longer text. Check the theater screen and the surrounding TVs after a read. No Hub detail dialog should appear.
- M turns sound on. Hold a ticket for longer than a musical phrase, switch messages and read changes. The window should remain audible as new notes begin. Muting and waking should stop sound.
- N finds unseen work. Looking alone adds no star. C displays this visit’s constellation. A or D chooses a star, E returns to its record and C returns to the room. Read something in each place to unlock the night train. Board from the passenger or the pause menu. Check that the ticket and windows recall the first choice from each day. Use a window to return.
- Tab pauses. Escape closes a record or chart first. Check controls, keyboard focus and mouse release and recapture. With reduced motion, idle frames should match and keyboard turning should work. After forcing WebGL context loss, Try again should restore the day, stars and train access.
- Filter by day and type. Use Ctrl/Cmd+K to start a fresh walk. Expect the selected day with all 23 activities available. **Wake up** should restore filter focus, rows and journal counts. In the empty week, all seven keepsakes should say “No activity” and unlock the train without adding any records. Return to the populated week and use **Open in workspace** while reading a request. Confirm the inspector selects it.

## Missing local repositories

Build, import a disposable Git repository and move its folder to simulate an unavailable source.

- Refresh from Workspace with the saved location missing. Activity sources shows Folder not found, the saved path, Locate folder and Stop tracking. Dismiss the warning and refresh again: the badge remains, without another toast or refresh error.
- Cancel Locate folder without changing tracking. Restore the original location and refresh: local collection resumes. Move it again and choose its new location: require that canonical path, available=true and a completed Git checkpoint.
- Stop tracking opens Arc ConfirmMorph in hold mode. Cancel and Escape preserve tracking; releasing a partial keyboard hold also preserves tracking, including with reduced motion. A completed hold clears source notices and leaves a compact green repository row with no path or action buttons. Focus moves to the resolved row. Tracking remains stopped after desktop restart and an independent SQLite read, while collected activity remains stored. Settings can restore tracking.
- Settings keeps stopped repositories in its collapsed Stopped repositories disclosure. Screenshots cover desktop, 390px, located, stopped/Undo and Settings states; require run.json passed, exit zero and cleanup.removed.

`tests/acquisition.test.ts` owns remote collection continuing while the local folder is missing, existing-folder Git/permission errors staying errors, and both sources resuming when a stopped repository is re-enabled through Settings or folder import. A missing Git executable must never be classified as a missing repository folder.

## Weekly line totals

In a populated week, find the compact addition and deletion counts at the right of the activity heading, below the four monochrome summary metrics. Open the metric with Enter. Check that only areas with counted files appear in the popover. Expand the compact Excluded Arc Accordion footer with Space and compare the file counts, excluded line totals and unindexed commit coverage. Escape returns focus to the metric. At 320px the type filters must remain reachable and the metric must fit within the timeline. At 200% zoom scroll the popover’s Arc ScrollArea to the last detail. Check an excluded-only week for the empty table replacement, a partially indexed week without exclusions for a single coverage note, and an unavailable week for static “Line counts unavailable” text in the heading. A week without commits shows a muted, static +0 −0.

## Acquisition ownership

`ActivityAcquisition` owns Effect coalescing, source serialization and FIFO batch admission. Acquisition and week-history tests cover first-batch fairness, retry sharing and durable checkpoints.

## Sub-features

- `activity.week`: selecting an earlier week loads its real Git commits.
- `activity.empty`: a completed empty manual refresh explains that no activity was found.
- `activity.recovery`: only failed sources appear; Retry clears recovered warnings.

## How to get to it (user POV)

The Journal hub opens at the current week. Use its Week picker and presets to navigate; Refresh activity updates the selection. The writing workspace also has a date picker and Refresh activity. Activity sources opens when a source fails.

## Driving it with Electron

Preconditions: `pnpm build`; for the existing diagnostic journey use `pnpm smoke:week-history` with Electron's desktop environment enabled. `tools/week-history-smoke.mjs` creates five disposable real Git repositories with commits authored two weeks ago, then imports them through application commands.

- **Current hub:** click `[aria-label="Refresh activity"]`; require the notification viewport to show `No activity found` and no healthy `Activity sources` control.
- **Earlier week:** click `[aria-label^="Week:"]`, choose `2 weeks ago` within `[aria-label="Presets"]`, then `Apply`; require five `.hub-activity` rows.
- **Range appearance (manual):** in the Week picker compare Oct 26–Nov 1, 2026 with Nov 2–8. The soft highlight must keep circular caps even on November's one-day first row, with an uninterrupted fill between dates. Review short slices at row/month boundaries, rapid selection changes, keyboard selection/cancellation and reduced motion. The shared Arc range picker uses fixed-radius clipping so narrowing a segment does not compress its corners.
- **Failure/recovery:** review the missing-folder recovery above.
- **Evidence:** retain the command, transcript, measured history-load time, screenshots before/after navigation and recovery, and a read-only stored-state check. Add the capture calls to this existing harness before claiming artifact-backed proof.
- **Workspace entry:** repeat date navigation from the writing workspace and verify its visible activity matches the selected week. The existing week-history diagnostic drives only the hub; report the workspace path as uncovered until exercised.

## Gotchas

The shared activity projection owns both timelines' rows, chip counts and day groups. `tests/hub.test.ts` owns canonical PR/date-range behavior; `tests/workspace.test.ts` owns project/day counts, search and kind narrowing, and previous-source isolation. Run these alongside `pnpm verify activity-days` and `pnpm verify activity-filters` after projection changes. Counts follow project and selected day. Search and selected kind narrow the rows while retaining those chip counts. Check both Hub and Workspace day selection and empty-day recovery.

Run `pnpm verify activity-counts` after a build to verify hub count updates through real Git refresh and IPC. It imports a disposable two-commit repository, adds eight commits, refreshes, requires five preview rows with a Show 5 more node and weekly counts of 10, and checks that chip and summary labels stay mounted. Both endpoints use the plural summary caption so the stationary-label check isolates digit motion. The summary uses the same inline Arc counter as the chips. Require `summary-counter-motion.json` to show moving digits in both regions, stationary labels and inherited summary typography, plus final summary values 10 commits, 0 PRs/reviews, 1 repository and 1 active day. Repeat with `GITORIAN_VERIFY_MOTION=stress` and require no moving digit frames in either region. The evidence directory retains actions, a screenshot, exit status, and cleanup results.

Fixture dates are relative to the run date. Import is setup, not UI-import proof. This diagnostic does not retain screenshots or independently reopen SQLite today. Timezone/DST cases are protected by existing behavior tests; preserve those until equivalent real journeys exist. An unavailable fixture is an intentional failure, not permission to point at a personal repository.

## Workspace filter toolbar

`activity-filters` changes All days to Wednesday. At desktop widths (`660px`, `760px`) all five Hub controls fit on one row; at narrower widths (`320px`, `480px`, `640px`) they stay on one row. When the controls overflow, arrow buttons and horizontal scrolling reveal every chip. At a 660px timeline check the original 12px side padding on activity chips, 6px gaps within each group and a flush first chip at rest. The hovered All projects pill should have 14px before the label and about 8px between the text and the chevron. Compare its trailing edge with the chevron above at the same zoom.

The title aligns with the day headings. At rest the Projects chip ends at the trailing edge of the timeline. The scroll-return capture also requires `sky-scroll-resume.json` to retain the ready canvas across an offscreen/onscreen cycle. The sky pauses drawing outside the viewport or while the document is hidden, retaining its WebGL resources and cloud clock. Reduced motion, context loss, and unmount still dispose the renderer. Review scroll-return timing manually; the lifecycle check protects against shader/texture recreation at the viewport boundary.

The Hub uses a sticky `HubFilterDock` around the same Arc controls. Its flow sentinel observes the Weekly overview scroll viewport, keeping docking independent of animated geometry. The title and weekly line totals scroll away. The active type highlight glides in track coordinates and shares the same calm translucent active fill as filtered Day and Projects chips.

- Both groups start moving on the same frame. When docked, measure from the leading edge of the day heading to the glass and from the glass to the visible row chevron tip. The gaps must match within 1px. An empty timeline uses the column width minus 27px as its visual span.
- Check both 5px inner insets, the 8px group gap, 1px divider and 53px viewport clearance. At desktop width expect zero overflow, arrows or visible scrollbar. At narrow widths jump past the sentinel and verify the capsule fills the column on one row with the divider hidden.
- Tab through the pinned controls and check that only the strip scrolls. Change a selection and verify that the glass stays centered through intermediate widths on dismissal.
- Check both directions under reduced motion. Only the resting and optically centered endpoints should appear during the opacity fade.
- Open Day above the sticky threshold, select Wednesday and start scrolling past the sentinel in the same interaction. In `hub-pick-scroll-frames.json`, the closing surface must stay within 2px of the anchor on every frame, including the inline handoff. Require intermediate dock movement during contraction, zero material delay during scroll and final optical gaps within 1px.
- Open Projects above the sentinel. Scroll the overview 12px, then 20px total, crossing the sentinel. Search keeps focus and the glass stays full width. Continue past 20px. In `hub-scroll-dismiss-frames.json`, require dismissal without trigger focus, continued page travel, anchor tracking and the same centered dock at rest. Horizontal toolbar travel and scroll inside the options list leave the picker open.
- With All days and All projects, scroll to the natural end of the timeline, open Projects and select developer-docs. In `hub-project-scroll-clamp.json`, require a shorter scroll height, a native drop of more than 20px to the new maximum and an open, focused search with the project selected.

In the stacked Workspace at 200% zoom, wheel and Tab must reach the filter strip. Check thousands separators in both the chip counts and activity subtitle.

Run `pnpm verify activity-filters` (also `pnpm smoke:activity-filters`) after a build. The journal-only sample journey requires one row and constant toolbar height at 280px, 320px, 480px and 760px, both idle and with multiple projects selected. At the start, only the right arrow exists; in the middle, both exist; at the end, only the left exists. Both arrows must share the chip row center, live outside the scrollbar track, and remain pointer-reachable with the scrollbar hidden in the workspace. A removed focused arrow hands focus to the scroll region. Record viewport left/width and normalized chip origin through start, middle and end states; arrow visibility must change none of them by more than one CSS pixel. The scrollbar must remain hidden at rest and after unhovered scrolling. A real mouse hover reveals it; leaving hides it again. Edge scrims keep chip text clear of the overlaid arrows, and the wider fade reaches beyond chip padding. The idle and selected-project rows must fit at 760px. The right arrow scrolls, focus reveals Projects without moving the activity list, and clearing projects retains row height. Vertical wheel input stays native. Project search/select/reset must escape the scroll clip, remain pointer-reachable, and return focus. Native keyboard checks cover opening Day, Escape, Tab to Projects, project search, selection and reset. Retain geometry observations, resulting screenshot, exit status and cleanup. `activity-days` also checks narrow-row layout and a clickable portaled Day menu in both the real Hub and workspace entry points.

In Demo data, the geometry check opens Projects in each screen and samples the visible popup every animation frame through multiple toggles. Require exactly zero drift in the popup and its input and a constant anchor width for that session. Close with developer-docs and survey-builder selected. The active chip should show developer-docs +1 at its natural width, wider than All projects and within 176px. The Hub picker opens inward, clear of the repository chart. Resetting clears the active fill. In both toolbars, search for two projects in succession, toggle each with Enter, then press Escape. Check that the chip shows the first project and `+1`, that rows and counts include both projects, and that deselecting the last project or choosing All projects restores the full scope. In the Hub, toggle another repository from the chart and check the picker and legend agree. Review pointer dismissal and reopening during close, including a narrow scrolled row and a docked Hub. The floating surface must follow the final chip position, blend its raised styling away during closing, and finish its width/height/position before returning inline. With reduced motion, selection and focus restoration remain immediate. The automated filter journey also reopens Projects during its closing transition and presses Escape then Tab; require the reopened search to stay usable and focus to remain on the Weekly activity list after the close finishes.

In the workspace, compare label typography immediately before and after the floating-to-inline handoff: the portal must retain the workspace font used to measure the chip. Labels that fit at rest must remain untruncated through closing; review both a dated day and a selected project.

The closing menu keeps its background, border and shadow through the main contraction, then fades them together as the chip settles. Check a quick open-close and reopening during that fade; the handoff must wait for the material transition as well as geometry, while reopening, reduced motion and a scroll-interrupted close have no fade delay.

## Day navigation and timeline disclosure

The Hub empty-day path records `hub-empty-day-date-frames.json` while selecting Thursday from a scrolled timeline. The Week value must remain inside its trigger as the shorter list clamps native scrolling. The date picker's closed shared label only measures layout for its own open/close morph, rather than unrelated Hub renders. The same journey still opens the week picker and applies presets afterward.

Run `pnpm verify activity-days` after a build. The disposable real Git fixture contains 120 Monday commits, five Tuesday commits and seven Sunday commits in the previous week. Both the hub and workspace are owning entry points for this journey.

- All days initially shows five records per day, weekday/date headings without daily totals, and an ellipsis timeline node only where more records exist. Show more reveals the remaining records in place; Show fewer closes only that day.
- The Activity day picker offers All days and all seven dated weekdays. In Hub and Workspace, selecting a day shows its abbreviated weekday and date, such as “Wed, Oct 7”. Check the same label padding and chevron gap for All days and dated choices, with the active fill visible and full dates in the menu. Sunday shows all seven records without disclosure. Returning to All days preserves expanded days. Thursday is empty and Show all days restores the overview. Week changes reset day selection and expansion.
- Day precedes Projects in both toolbars. At rest the Hub scope group sits at the end of the timeline. When pinned an 8px gap separates the two groups.
- Hover between preview rows during the first expansion and collapse of the seven-record day. Require `hub-disclosure-hover.json` and `workspace-disclosure-hover.json` to show at least three intermediate highlight positions in each direction; list resize notifications must not snap a running row-hover spring to its destination.
- Pointer disclosure reverses from its current height. The recorded intermediate heights must demonstrate movement. Close a 120-row day from its visible trailing button using real pointer input. Require `hub-collapse-motion.json` and `workspace-collapse-motion.json` to keep panel height and returning scroll synchronized within two CSS pixels, including the first and last frames; this catches both competing scroll springs and transient auto-height measurement collapse. Keyboard activation retains visible focus; closed content is inert. Reduced motion removes height travel.
- Activity type chips in both surfaces show seven total/commit records and zero requests on Sunday, zero on empty Thursday, and restore 132 total/commit records for All days. Weekly summary counts remain unchanged by day selection. Project and type filters, inspection and citations remain available. The configured journal timezone owns day boundaries.
- Retain `actions.jsonl`, hub/workspace preview screenshots, `activity-days.png`, `journey.json` and `run.json` with successful exit and cleanup. This fixture proves real Git acquisition and desktop interaction; no external integration is used.

Workspace navigation requests a bounded `view` for the selected week and follows activity-page cursors. Metadata and event dates live in relational tables in `journal.sqlite`; patch bodies load separately. Check `tests/week-history.test.ts` for cached-history/timezone behavior and `tests/database-integrity.test.ts` for atomic batch/checkpoint rejection.

## Hub and workspace command rejection

When reviewing refresh failure and retry, check Hub and workspace for one toast, a pending state, a repeated failure and recovery. Diff load errors remain inside the inspector.

Command-boundary notifications share one policy for loaded Hub and workspace foreground failures. Loaded-state polling is silent, successful acquisition source warnings stay with BackgroundNotifications, and draft and inspector recovery stay with their surfaces. Other foreground rejections offer Retry action for the original command rather than retrying refresh.

Background polling remains quiet. A rejected foreground view offers a Retry action that recovers the original request.

## Startup recovery

Review startup failure in Hub and workspace. Check keyboard retry, optional diagnostics, pending feedback and exact clipboard copy.

## Repository activity waffle

The Hub uses the borderless waffle chart with stored activity only. `pnpm verify hub-dialog` captures `repository-waffle.png` using four disposable Git repositories with 18, 11, 7 and 4 commits. The expanded 40-activity timeline retains the desktop sticky-position check and `repository-sticky.png` capture before the existing dialog journey.

The waffle shares the day chart's 260px width and right edge. Check that the week picker and overview start at the same edge, the Settings glyph aligns with the shared trailing edge at rest, and the timeline has a single gutter before the waffle. Resize the window and check that the Settings button stays fully clickable when the header wraps. Both section titles share a baseline at rest. The repository heading centers against the docked filters. The card has no internal scrollbar or height cap.

## Large-list performance and identity regressions

With a busy disposable journal, check the repository summary, linked highlighting, bounded row rendering, keyboard focus and focus retention during resize.

`tests/repository-summary.test.ts` owns exact aggregate totals, bounded categories, and duplicate-name disambiguation. `tests/waffle-allocation.test.ts` owns positive tiny-category visibility (999:1 and a million-to-one skew) and nonzero percentage formatting. Check the empty-title fallback when reviewing activity rows. Ordinary disclosure animation remains covered by `pnpm verify activity-days` on its existing 120-record real-Git fixture. Historical development-mode stress measurements, focus-promotion/reorder probes, width/zoom captures and source patches remain under `.ai-docs/verification/hub-stress-*`; the preview harness and its app controls were retired for release.

The same journey also seeds a 600-activity week across four 150-record days and opens the workspace. Expanding all days must keep fewer than 100 activity rows mounted; Tab reaches offscreen rows, Enter selects the inspector activity, resizing retains focus, and project filtering leaves four keyboard-selectable records. Ordinary small-week disclosure motion remains owned by activity-days. Run both hub-repositories scenarios; their profiles and evidence are isolated.

## Continuation and quota outcomes

`tests/git.test.ts` compares a continued merge-DAG scan with an independent native Git walk while refs move. `tests/acquisition.test.ts` reloads staged large-PR pages from a separate SQLite connection and requires no replay of completed pages. `tests/http.test.ts` verifies retry-inclusive scoped turns and account allowance across token rotation/restart, foreground eligibility and refill. The acquisition owner also proves source stop aborts the last owned HTTP request and retains its cancelled checkpoint. Pending provider overflow remains visible as incomplete evidence, while other contributions can advance. Preserve the existing week-history fairness, timezone/configuration and stop/resume outcomes when changing these paths.

Review regressions: acquisition must retry rolled-back body/membership pages and recover acknowledged-lost commits from the durable cursor; removed repositories must not consume account staging slots. Date-range expansion advances a 2,000-row metadata cursor atomically with projected evidence. GitLab reconciliation advances past restored incomplete markers. These outcomes belong to the existing acquisition, refresh-history and GitLab tests.

## Source activity states and recovery

Review source status and stop tracking from Hub and workspace using isolated repository fixtures.

- The `Activity sources` button is the first action from the left in both header utility groups and carries a 6px warning dot. It appears while a tracked source has an error or a confirmed missing folder. Open it from each header. In the source-activity fixture, only the unresolved account assignment produces a warning. The queue groups completed Local Git sources into one row; collecting and automatic waits use named status icons. The progress track counts individual completed sources.
- Activate a clock icon with the keyboard to inspect its automatic-wait reason. Stop refresh moves only the selected source to a stopped icon with Resume. Reload retains the stopped state; an independent read-only SQLite query after Electron closes confirms `cancelled` with no retry timer.
- Escape closes the dialog and restores the source trigger. Choose account closes it and opens Workspace settings at Repositories.
- Check 390px and 320px layouts and 200% Electron zoom under reduced motion. Preserve full readable text and reachable controls without horizontal overflow. `contrast.json` records measured text pairs against their opaque rendered surfaces.
- After clearing the fixture's only error, reload with paused and stopped sources still present; require no source button or warning toast. Retain header screenshots before/after recovery and cropped utility groups alongside desktop, automatic waits, stopped, wait-reason, narrow and zoom PNGs, cropped dialog images, contrast measurements, persisted-source.json, trace and run.json. Require passed/exit-zero/cleanup success.

Check that scheduling waits stay quiet and each unresolved error produces one notification across running/retry transitions. A completed refresh clears that notification identity. `tests/week-history.test.ts` owns due pauses without windowEnd, unassigned-account retries, disconnected-account exclusion, and staged-page priority. `tests/acquisition.test.ts` owns saved queue reasons, slot recovery and account-check cooldowns followed by successful assignment. Existing quota/foreground allowance coverage remains in `tests/http.test.ts`.

The production queue replaces the design preview. No sample data, preview launchers or sample controls remain in the renderer. Both header entry points use the same real state and command runner.

Token-renewal regression: `tests/acquisition.test.ts` runs expired synthetic credentials through the real journal Layer. A lost renewal response that deactivates the account must persist an actionable reconnect error, count as a source problem, and have no automatic retry timer. A declared temporary 503 must leave the account connected and source quietly paused, eligible for continuation after retryAt. In Electron, verify that Reconnect opens Settings and Stop, Resume and Retry execute their source actions. Action types, rather than their visible copy, select those commands.
