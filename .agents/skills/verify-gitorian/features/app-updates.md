# Windows updates

Use `pnpm verify app-updates` on Windows. The real updater downloads a throttled fixture over loopback. Scheduling, provider responses, faults and the final installer launch are controlled. Use the seeded draft ID and week for all writes.

- Check that unsupported, idle, checking, downloading, corrupt, failed and installing states keep the header clear. Repeated checks must not duplicate downloads. Exclude prereleases and downgrades.
- Type through an autosave during download. Preserve editor identity, focus and text. Check `writing-performance.json` for input-to-paint p95 below 100 ms, worst input below 350 ms and frame gaps below 500 ms.
- Once ready, check both headers and a single toast per version without focus theft. Test Alt+T, Tab, dismissal, Escape, navigation, reload, minimum window width, 200% zoom and reduced motion. Dismissal leaves the header action available.
- Update now must checkpoint the final keystroke. Pending images, unsaved Settings or failed saves block installation. Simulate launch failure, check editing resumes without quitting, then retry. Compare `installer-handoff.json` and the closed database with the final writing. Use the application-work and database-worker tests for draining and durability.

## Actual unsigned installation and restart

For installer changes, `node tools/verify-update-install.mjs` builds two unsigned Windows NSIS fixtures with a separate product, profile and loopback feed. Check hashes, ordinary exit with an update ready, reopening the old version without a repeated toast, explicit installation and restart with the latest writing intact. Require independent SQLite confirmation, a passing run, removal of fixture registration and cleanup. Never replace a personal installation.

[Release verification](../../../../docs/release-notes.md#maintainer-verification) covers the hosted installer, blockmap, feed and checksums. Local fixtures do not publish releases.
