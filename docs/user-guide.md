# Using Gitorian

[Back to the Gitorian overview](../README.md)

## Getting started

1. Install [Git](https://git-scm.com/downloads) and make sure `git` is available on your `PATH`.
2. Open Settings → Repositories and choose a folder containing your local Git repositories. Review the discovered repositories, select those to track, and import them.
3. Check each repository’s author emails, history start, remote, and comparison base. The app reads existing local refs. Fetch repositories with your usual Git tools when you need newer remote history.
4. Open a week, review activity and diffs, and start writing. Drafts save locally. You can cite activity in an entry.
5. Connect GitHub or GitLab to add remote activity and complete the setup checklist. Connect Notion to publish. Find autosaved local writing under **Previous entries**.

You can dismiss the checklist and use local Git activity and writing without connecting an account.

Add screenshots and diagrams with `/image`, clipboard paste, or file drop. PNG, JPEG, still WebP, and self-contained SVG are supported up to 5 MB and 40 million pixels per image (10 files at a time). Images save locally and remain available offline. Write a caption directly below an image. It also supplies alternative text and the Notion caption. Image actions appear in its upper corner, with a compact menu for small images. Click an image for a lightbox with zoom, navigation, and download controls. Drops show an insertion guide, imports show a skeleton, and failures clear the placeholder with an error toast. Finish or cancel image imports before publishing. Templates support the same images.

## Updates

Updates download in the background while you write. Once ready, a toast and an icon with a white dot appear in the hub and writing workspace. Choose **Update now** to save your writing, install and restart, or dismiss the toast and use the header icon later. Quitting normally does not install an update.

## Data storage and privacy

The app stores journal state in `journal.sqlite` in Electron’s per-user application data directory (`app.getPath('userData')`). Default locations are `%APPDATA%/Gitorian` on Windows, `~/Library/Application Support/Gitorian` on macOS, and `$XDG_CONFIG_HOME/Gitorian` or `~/.config/Gitorian` on Linux. SQLite may also create `-wal` and `-shm` files.

This database is **not encrypted**. It includes image bytes, drafts, repository paths and remotes, author emails, imported activity, cached diffs and revision evidence, and cached Notion entries. Treat it as private source and writing data. There is no app-operated journal storage or analytics service. A small OAuth helper handles Notion credential exchange and refresh. Connected integrations make requests to GitHub, GitLab and Notion. External links and Notion avatars can also access the network. Publishing sends the entry content, images, and citations to the chosen Notion destination.

Gitorian keeps integration tokens outside the journal. Electron `safeStorage` encrypts tokens when a supported operating-system credential backend is available. Otherwise, including Linux’s `basic_text` backend, you need to sign in again after restarting. Disconnecting removes the local credential and preserves cached work. Revoke access at the provider to invalidate it remotely.

Use **Settings → Backup** to export or import up to 512 MiB of JSON. Exports use format 4 and include writing, activity, account metadata, remotes, author emails, patches and all imported images, including removed ones. Local folder paths, credentials and acquisition checkpoints are omitted. Keep backups private.

**Import replaces this device’s journal.** Formats 3 and 4 are accepted. Locate the repositories and reconnect accounts after restoring. For a full local copy, close the app and copy its entire data directory. Encrypted tokens may be tied to your machine or account.

## Integration setup and permissions

### GitHub (optional)

In Settings > Connections, choose **Sign in with GitHub**, then follow the browser sign-in and device-code prompts. Everyone authorizes Gitorian's shared OAuth app using their own GitHub account. No app registration, client ID entry, or client secret is needed. Authentication runs directly between your device and GitHub. No Gitorian authentication server is involved.

Sign-in requests `repo`, `read:user`, and `user:email`. These allow private repository access, reading your profile, and reading your account email addresses to match authored activity. **The `repo` scope also grants write access**, even though the current GitHub integration only reads repository activity and diffs. Review this broad grant before authorizing, particularly for work repositories. Organization policies may restrict access. Use GitHub.com remotes. Self-hosted instances are unsupported.

### GitLab (optional)

In **Settings → Connections**, add a GitLab.com account and approve the device code in your browser. Gitorian requests `read_api` and `read_user` for your profile and project activity. It imports merge requests and review comments. A review comment does not imply approval.

You can connect multiple GitHub or GitLab accounts. If automatic matching is ambiguous, choose the account in **Settings → Repositories**. Author email filters are independent.

### Notion (optional)

In **Settings → Connections**, choose **Connect** next to Notion. Approve access in the browser, select an accessible page or choose **Create a new page**, then confirm. To change the destination, open the selected page in Settings. Read, insert and update permissions let the app read entries and publish edits.

A hosted [OAuth helper](notion-oauth.md) exchanges and refreshes credentials. It does not store them permanently. Journal text and images travel directly from the desktop to Notion.

## Known limitations

- Published installers target Windows x64 and are unsigned. Other platforms have development packaging.
- Imports depend on accessible local repositories, matching author emails, the configured history range, and available refs. Remote activity needs network access and sufficient provider permissions. API limits can delay collection.
- Large diffs are limited (approximately 2 MB). Individual GitHub detail lists above 3,000 records are rejected. Use the original repository or provider for complete evidence.
- Notion conversion supports a subset of its content model. Complex blocks may not round-trip exactly. Publishing can modify remote page content. Review uncertain publish results in Notion before retrying.
- Backups are manual. There is no built-in synchronization of the local database across devices, and publishing keeps a remote snapshot of your locally autosaved writing.

## Writing in Arabic, Turkish and other languages

You can mix Arabic, Turkish and English in one entry. Automatic direction follows the first strong character in each block. Numbers and emoji at the start do not choose a direction. Titles also choose direction automatically.

Writing direction is automatic, with no document or block direction buttons above the writing area. Code blocks remain left-to-right.

Lists, checklists, quotes and toggles follow their writing direction. Image captions detect their writing direction automatically. Imported direction settings are saved with your writing and templates and survive backups. Inserting a template preserves its source policy without changing surrounding writing. Rich clipboard blocks carry direction. Inline text uses the destination paragraph, and plain text/Markdown uses the destination policy.

Arabic and Turkish text can publish to Notion. Notion chooses remote direction automatically because its integration interface does not expose manual direction settings. Local overrides remain available when the remote content is unchanged. Editing the body in Notion replaces the local published copy on refresh, without reconstructing unsupported overrides. The app interface and formatting command names remain English. Language-specific search matching and spellcheck dictionaries are separate from writing direction.

## Cite an activity while writing

Place the caret in the draft, or select text to replace. Choose **Cite in entry** in the activity inspector, or drag an activity row to a word in the draft. Undo restores the previous writing.

On the Hub, choose a day bar or a repository in the chart to filter the timeline. Choose it again to clear that filter. The day chart also filters Workspace activity. Use arrow keys to explore a chart and Enter or Space to select.

Use **Alt+←** and **Alt+→** to change weeks outside a text field, **F5** to refresh, and **Ctrl+,** to open Settings. In Workspace, `Ctrl+\` toggles focus on writing, including while editing. On macOS, use **⌘** in place of Ctrl.

Press **Ctrl+K** (**⌘K** on macOS) to open the command palette. Search for an activity by title, kind, repository, branch, SHA or request number. Use the arrow keys to highlight it. Press **Enter** to inspect it or **Ctrl+Enter** (**⌘Enter** on macOS) to cite it at the draft caret. The **Cite** button in the palette works too. Press **Escape** to return to your previous control.

Click a citation to open its provider page. Activities with only a local source open in a Gitorian reference window. Local references publish to Notion as plain text.
