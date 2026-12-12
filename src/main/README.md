# Main process

[index.ts](index.ts) chooses the desktop or recovery role. [desktop-main.ts](desktop-main.ts) builds a single `ManagedRuntime` with [desktopLayer](desktop-layer.ts). Follow IPC through [ApplicationWork](application-work.ts) to [JournalService](service.ts). Compose [Effects](../../docs/effect.md) within this runtime. Keep synchronous domain and SQLite work in ordinary TypeScript.

## Where to change behavior

| Area                                                 | Owner                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Admission, background work, draining and shutdown    | [ApplicationWork](application-work.ts)                                                    |
| Refresh, backfill, suspension and source checkpoints | [Activity acquisition](activity-acquisition.ts)                                           |
| Revision capture, details and fallback               | [Activity records](activity-records.ts)                                                   |
| Accounts, authorization and repository assignment    | [Provider accounts](provider-accounts.ts)                                                 |
| Provider context and contribution identity           | [Remote contributions](remote-contributions.ts), [GitHub](github.ts), [GitLab](gitlab.ts) |
| Transport priority, retries and reader lifetimes     | [HTTP](http.ts), [shared requests](shared-requests.ts)                                    |
| Notion setup, authenticated access and content       | [Connection](notion-connection.ts), [requests](notion-request.ts), [Notion](notion.ts)    |
| Publication intent, progress and reconciliation      | [Journal publishing](journal-publishing.ts)                                               |
| Domain writes, workspace reads, backup and restore   | [JournalDatabase](journal-database.ts) and [storage rules](../../docs/database.md)        |

Use [the journal Layer](journal-layer.ts) in [fixtures](../../tests/fixtures.ts). Vary native adapters at the boundary. Preserve HTTP status and retry time, transport causes, interruption and typed connection, validation and durability failures.

## Work and persistence

- `startRefresh` acknowledges visible admission. `refresh` waits for completion. Release only your own scoped suspension. Restore suspends producers and drains accepted work before replacing the journal.
- Register shared readers before starting preparation. Clean up even if execution never starts. Interrupt shared transport when the last reader leaves. Module disposal waits for accepted preparation and credential rotation.
- Persist publication intent before dispatch. Checkpoint page IDs, uploads and replacement progress before resumed mutations. Reconcile uncertain outcomes instead of replaying writes. A failed confirmation must roll back provisional local changes. See [Notion setup](../../docs/notion-oauth.md) for credential and destination activation.
- Patch named diff preferences inside the worker transaction. General settings saves preserve the latest diff preferences and destination. Reference windows may save diff preferences even during recovery, with general settings and content writes still blocked.

## Provider account invariants

- Identify accounts by provider, host and numeric user ID. Keep tokens in the vault. Prepare before staging, activate against the prior generation and credential key, then clean predecessor keys. Preserve recovery markers on failure. Disconnect fences late rotations. Session-only connections keep tokens in memory.
- Match verified emails, personal namespaces and bounded access checks. Unknown access remains unresolved. Preserve explicit assignments until automatic matching is requested. Assignment and activation own account and project fields. Changing a remote clears them with explicit SQL NULLs.
- Retain stable activity IDs and original project provenance. Numeric project identity takes precedence over aliases. Archive former remote-only membership while keeping local qualification, selections and revisions reachable. Validate the session lease and configuration inside acquisition and detail transactions.
- Both providers use `remote:<repositoryId>`. GitLab reviews are authored non-system comments on someone else's merge request. Revisit old merge requests across pages. Fail capture on unavailable or truncated diffs.

## Bounded acquisition

Git and remote rounds progress independently. Give each repository a batch before continuing. Run assignment checks in the remote lane.

- [Git](git.ts) traverses captured tips with a body or membership cursor. Bound membership batches to 1,000 SHAs and 25 aliases. Losing captured objects discards the traversal cursor only. Keep retained history in SQLite. Advance proposals after the [evidence transaction](../../docs/database.md#queries-and-writes) commits.
- [Contribution pages](contribution-pages.ts) checkpoint version-specific work, capped at 4 MB and two staged sources per account. Preserve incomplete reasons on overflow. Explicit Stop frees staging while keeping finalized evidence. Quota yields and restarts retain pending pages. Retry on a new version or explicit request.
- `Http.withBackgroundTurn` counts actual dispatches, including probes, nested reads and retries, against a 25-request turn. A separate account allowance replenishes at most once per second subject to quota. Preserve cooldowns and foreground capacity across rotation and restart. Keep response caches credential-scoped. Resume on the next eligible refresh.

## Desktop diagnostics and recovery

[Desktop diagnostics](desktop-diagnostics.ts) runs a detached Windows watchdog. Other platforms retain local reporting. The native recovery dialog uses temporary browser storage without opening the journal or credentials. For restart, checkpoint writing and try cooperative shutdown first. Preserve the profile lease, original process handle, process-tree creation-time checks, watchdog exclusion and confirmed exit before relaunch.

[Recovery admission](recovery-admission.ts) keeps acquisition paused after unexpected exit or interrupted recovery. Cache misses must respect source admission. Only **Resume automatic refresh** clears the pause. A storage deadline requires **Reopen journal**. Verify uncertain writes before retrying.

[Incident reports](incident-reports.ts) retain bounded metadata and reviewed frames for up to ten reports or fourteen days. Exclude raw messages, arguments, paths, URLs, writing and secrets. Keep Copy and Save consistent and allow in-memory access if persistence fails. Use the [crash recovery recipe](../../.agents/skills/verify-gitorian/features/crash-recovery.md) for desktop checks.
