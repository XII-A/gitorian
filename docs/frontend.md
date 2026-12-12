# Renderer conventions

Start in [App.tsx](../src/renderer/App.tsx) for navigation, IPC replies and restore handling. [WeeklyHub](../src/renderer/WeeklyHub.tsx) and [Workspace](../src/renderer/Workspace.tsx) own screen state. [WorkspaceReference](../src/renderer/WorkspaceReference.tsx) is a separate, read-only activity window. Route native operations through the typed preload bridge.

## Shared UI

- Reuse the [installed Arc components](../src/renderer/components/arc/) and their local props. [src.tsx](../src/renderer/src.tsx) loads foundation and fonts once. Use semantic color, type, spacing and radius tokens, shared motion tokens and page stylesheets. Keep CSS module internals private.
- Body and display use bundled Geist Sans. Use Geist Mono for code, paths and identifiers, tabular figures for changing numbers and system fallbacks for scripts and emoji. Keep dark startup independent of the OS and preserve light tokens.
- Use Arc Accordion for disclosure, Popover for optional content, Tooltip for short hints and named ScrollArea viewports for constrained lists. Keep native text editing and scrolling intact. Restore focus after dismissal. Support keyboard, zoom, [desktop window sizes](../.agents/skills/verify-gitorian/features/README.md), reduced motion and reduced transparency.
- Show actionable errors at their point of recovery. Keep raw diagnostics out of the UI. Background polling stays quiet. A failed diff leaves other tabs usable and preserves cached evidence. Distinguish loading, missing evidence, failure and a confirmed empty result.
- Preserve snapshot versions, restore fences and unchanged record references. Apply incoming snapshots as transitions. Avoid synchronous list layout or full-row renders during typing, polling and pointer movement.

## Find the owner

Read the [verification recipe](../.agents/skills/verify-gitorian/features/README.md) for the changed interaction. Paths below are relative to `src/renderer/`.

### Weekly activity

`use-week-history.ts` requests missing coverage. `activity-projection.ts` owns journal dates, PR placement and both timelines. Reuse `useActivityProjection` for rows, chip counts and day groups. Search and kind narrow the result within the project and day scope. Build previous-source groups on demand.

`ActivityDays` owns disclosure and virtualization. Preserve focus by activity ID, invalidate measurements on width changes and limit hover geometry to visible rows. `ActivityFilterStrip` scrolls independently of the overview. Keep portaled project selections stable as results change. The waffle and timeline share repository markers. Preview dims unrelated rows without changing filters.

### Inspecting changes

`HubActivityDialog` owns its request and selection. `WorkspaceInspector` and `WorkspaceReference` share details and diff controls. `diff-preparation.ts` restricts hover and focus reads to cached evidence. Keep patch bodies out of snapshots and verify revision identity before reuse.

`diff-loader.ts` shares parsing. `DiffSurface` hosts the code view. `code-highlighting.ts` supplies the lazy syntax runtime. Preserve original source for copy. Keep binary or unknown counts distinct from zero. Save only changed fields through `diffPreferences`. Docked and detached split choices are independent.

Render Mermaid locally with bounded input, strict configuration and inert images. Keep source available on failure. Never insert authored SVG into the app DOM.

### Writing

`WorkspaceDraft` owns autosave, recovery and publishing. Checkpoint before navigation or update. Resolve version conflicts explicitly and keep both copies until acknowledgement. A citation replaces the saved editor selection in one undo step. The command palette and shortcuts must respect editable fields and overlays.

`journal-extensions.ts` configures the shared editor and template. Use `loadWriting` for external replacements so root direction and children change together. Preserve inherited direction on whole documents, materialize it for complete rich blocks and keep the receiving policy for inline text. Code stays LTR. Use logical CSS properties. The [writing recipe](../.agents/skills/verify-gitorian/features/writing.md) covers native input, clipboard and multilingual cases.

`journal-images.tsx` maps pending imports across edits. Ignore late results after cancellation, restore or a document switch. Only asset IDs and descriptions belong in the document. The main process validates bytes and owns the native chooser. Restore editor focus after picking. Regenerate both emoji atlas assets with `tools/generate-emoji-atlas.mjs` on Windows when the catalog changes.

### Settings and startup

`Settings.tsx` and `settings.css` own the dialog. Defer repository fields until expansion, preserve edits when filtering and keep account assignment independent of author filters. `ProviderConnections` owns attempts, polling and cancellation. Reject stale results. Keep credentials out of renderer state.

`use-onboarding.ts` derives completion from a connected account and a tracked repository. Visibility is scoped to the restored journal. `OnboardingSetupLayout` isolates preview text from fractional disclosure heights. `AppUpdates` uses a separate preload interface so progress stays out of journal snapshots.

On Windows, [the main process](../src/main/desktop-main.ts) disables Chromium's cursor hiding while typing because a native chooser can inherit an invisible pointer. Recheck the [upstream fix](https://github.com/chromium/chromium/commit/a2be9eeac1d506dae63b2994cd605d83bb7622ea) before removing the workaround.
