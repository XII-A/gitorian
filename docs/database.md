# Local journal database

The desktop opens `journal.sqlite` in its profile. Use [a disposable development profile](development.md#run-locally). The journal, recovery copies and exported writing contain private data.

## Ownership and interface

- [JournalDatabase](../src/main/journal-database.ts) exposes domain operations. The [worker client](../src/main/database/worker-client.ts) sends them to [one owning worker](../src/main/database-worker.ts). Keep SQLite and Drizzle in the [engine](../src/main/database/engine.ts) off Electron's main thread.
- Use immediate transactions, WAL, foreign keys and synchronous FULL. A commit advances the snapshot sequence. Restore changes the generation and fences old commands. Drafts also check an expected version. Identical retries may return the committed draft. Conflicting edits preserve the renderer recovery copy.
- Drain accepted work on shutdown. Reject outstanding requests when a worker fails. Reopen for later commands and verify uncertain writes before retrying.

## Queries and writes

Use the [schema](../src/main/database/schema.ts) for table names and relationships. Keep IDs, dates, status and queryable relationships relational. Rich documents, bounded settings and cursors can remain JSON. Images are BLOBs. Patch text is stored once per hash.

- `readWorkspace` pages a local-date range, normally 500 activities with a maximum of 2,000. Include selected evidence, inspector pins and linked context. Keep patches and full acquisition history out of replies. Save a draft and its image references without exporting the journal.
- `entryHistory` searches 50 summaries per page. Prefer linked local writing over the published snapshot before search and pagination. Include image-only and cleared linked entries. Skip empty generated placeholders. Load bodies separately by `local:` or `notion:` ID, validating the caller and generation around the read.
- `applyAcquisitionBatch` commits evidence, configuration and continuation together. Append idempotent Git history deltas. Reproject retained history by repository and activity ID in pages of up to 2,000, saving eligible IDs and the cursor atomically. Reload committed progress after a failed or unacknowledged transaction. Incomplete provider pages cannot establish full coverage.
- Commit publication intent before sending writes. Reopen interrupted attempts as unknown and reconcile before retrying. Confirm entry, selection coverage and draft linkage together. Keep [provider credentials and cleanup](../src/main/README.md#provider-account-invariants) outside portable data.

## Migrations

1. Edit the schema and run `pnpm db:generate --name=<intent>`. Commit the generated SQL and snapshot under [resources/migrations](../resources/migrations). Applied names and hashes are immutable. Reject unknown ledgers or changed hashes on open.
2. Review table rebuilds for STRICT tables, unique keys, deferred activity/revision foreign keys and preserved IDs, selections and revisions. SQLite ignores foreign-key toggles inside a transaction. The engine temporarily disables enforcement around Drizzle migrations and restores it afterward. Include an in-transaction foreign-key check for rebuilds so broken relationships roll back.
3. Test upgrades from the preceding release and new journals with [native storage and desktop checks](../.agents/skills/verify-gitorian/features/database.md). Keep ORM and Kit pins compatible and ship migration resources.

## Recovery, retention and privacy

Export writes format 4. Restore accepts 3 and 4, converting legacy names on input. Validate documents, images and relationships before replacement. A failed restore must leave the journal intact. Preserve disconnected account and project metadata, writing, evidence, images and uncertain publication progress. Omit secrets, local paths and machine checkpoints. Reattach repositories and restart acquisition after restore. For a live recovery copy use SQLite backup so WAL commits are included.

Collect caches in bounded batches. Protect selected, covered and publication-linked revisions, unresolved attempts and the latest confirmation per draft. Unpinned patches and older resolved attempts expire after 30 days. Keep imported images, including those owned only by a recovery copy, until an explicit restore replaces the image set.
