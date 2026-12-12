# Local database

Read [database design](../../../../docs/database.md) before changing persistence. Seed disposable profiles with [seed-journal](../../../../tools/seed-journal.mjs) or named domain commands.

- `pnpm test tests/journal-database.test.ts tests/database-worker.test.ts tests/database-integrity.test.ts` covers stale writes, rollback, worker death before and after commit, retries, restore fencing and migration rejection. Check foreign keys independently for schema changes.
- For changed desktop behavior, exercise [import](repository-import.md), [writing](writing.md) or [recovery](crash-recovery.md). Compare acknowledged UI results with a read-only query after exit. Include older entries, pagination, search and reload with an empty current week when changing history.
- `pnpm smoke:writing:release` measures input and autosave on a large synthetic archive with the production renderer. `pnpm smoke:writing` replays input in development. Set `WRITING_IMAGES_COUNT` for large images. Report sample sizes and timings separately for storage, typing and each renderer.
