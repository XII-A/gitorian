# Writing

Use a disposable journal. Open the selected week from the Hub, start an empty week from Workspace and resume a saved draft. Verify the entry belongs to the selected week and the breadcrumb returns to the Hub.

## Persistence and recovery

- Type with native input. Check the visible save state and acknowledged draft body after a pause and during continuous typing. Navigate immediately after a final edit. Reopen the profile in a new process and compare the stored body, title and selections. A renderer reload alone proves only reload.
- Inject a newer recovery copy, reload and check recovered text. Simulate a failed save, edit again and retry from the single notification. Exercise both version-conflict choices, failed confirmation, retry, focus return and persistence. Keep fault setup separate from input evidence.
- `pnpm smoke:history-reader` covers previous entries. Also search by body, displayed and ISO date, page through local and unlinked Notion results, open older writing with an empty current week and resume editing. Check pending reads and focus on return.
- `pnpm verify publishing` simulates Notion. Check creation, updating the same entry, failure feedback and the independently persisted writing. Keep credentials and live destinations out of fixtures. For install checkpoints see [app updates](app-updates.md).
- For typing latency use [the database recipe](database.md). Keep release and development measurements separate.

## Editing and clipboard

- Type embedded slashes. Dismiss a query with Escape, outside click, Close menu and Space. Continue typing, then try a multiword command. Insert a saved template mid-paragraph. Undo in one step and verify subsequent edits leave the template unchanged.
- Insert a checklist through the formatter and shortcut. Type beside the checkbox, continue with Enter, exit, Backspace and undo. In a toggle, test summary and body entry, indentation, repeated blank lines, deleting a middle blank without losing later siblings, outdenting a trailing blank and returning from the only placeholder to the summary.
- Type and paste fenced code, select a language by keyboard, copy exact whitespace, wrap, unwrap and undo. Reopen and check language and source, including an unknown language. Readers allow copy and local wrapping without editing.
- Right-click and use Shift+F10 in title, body and read-only text. Test rich cut, undo, paste and pointer selection. Select All starts within a paragraph, list or code block and escalates on repetition. Moving the caret resets it. Check spelling suggestions and learning in prose, suppression in code, focus return and the spellcheck preference.
- `pnpm verify citations` replaces a saved selection. Inspect, cite, continue typing and undo. Verify the palette with a GitLab reference such as `!127`, Home/End after scrolling, modified Enter and Escape. Try drag/drop, detached citation, provider links and local reference windows. Local citations publish as labels.
- Check `:rocket`, `/emoji`, search, category tabs, rapid scrolling, Escape and Recent after reopening. Check the picker in a constrained editor pane, at 200% zoom and in RTL layouts. A fresh read-only entry should not load the editor atlas.

## Images and language

Run `pnpm smoke:images` for picker, paste, drop, offline reopen, private URLs and restore. Use `IMAGE_SMOKE_REGRESSIONS=1` for caption, tooltip, SVG and slash-picker regressions or `IMAGE_SMOKE_LIGHTBOX=1` for fit, zoom and pan. Check insertion guides, typing during import, cancellation, stale results after a week switch, undo, focus return and captions in draft, template and reader. Confirm the lightbox keyboard controls, accessible description and focus restoration.

Mix Arabic, Turkish and English in titles, paragraphs, checklists, quotes, toggles and multiline captions. Check first-strong direction, marker placement, shaping and wrapping after reopening. Code stays LTR. Complete rich blocks retain source policy. Inline and plain text inherit destination policy. Check template insertion, Markdown, drops and partial block merges. Verify published text without injected direction controls and preserve local overrides on unchanged refresh.
