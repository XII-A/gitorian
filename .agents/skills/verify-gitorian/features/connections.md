# Connections

Use Settings → Connections with simulated providers. Record only redacted requests, account assignments and persisted results.

With no accounts, check that all three cards have aligned logos, titles and Connect buttons with equal spacing between cards. Connecting the first account changes only that Git provider's action to + Add account. Disconnecting its last account restores Connect.

## GitHub and GitLab

- Connect two GitHub identities and a GitLab account. Verify automatic and manual device-code copy, pending state, scoped cancellation, retry and confirmation. Show the row only after confirmation. Check fallback initials, including emoji and blank names, and access to truncated values.
- Healthy accounts offer Disconnect. Test cancel, confirm by username and reload. The row disappears while cached work and drafts remain. Re-adding the identity restores assignment. Simulate rejected renewal and reconnect with the wrong account. Check the mismatch and preserve every identity.
- Import fixture repositories with different author emails. Verify automatic matches without widening author filters. A public repository readable by both accounts needs a choice. Save a remote, override its account, reopen and reset to Automatic. Unrelated saves preserve project identity. Delayed reads across account or remote changes must not commit stale results.
- Check GitLab merge requests, commits and comments on older requests. Confirm original timestamps, parent linkage, labels, links, file counts, patches, citations and selected evidence after restart. Unavailable diffs stay distinct from empty changes.

Use `tests/connections.test.ts` for provider lifetimes, rotation and account isolation. Use `tests/provider-storage.test.ts` for assignment and persistence.

## Notion

`pnpm verify notion` exercises real loopback, handler, IPC, vault and journal boundaries with simulated provider and browser responses. Check page discovery, search, tree expansion, link lookup, selection and explicit creation. Cancel, retry, reconnect and disconnect. Confirm the saved page and icon after reload and no duplicate on recovery. Review keyboard focus and avatar handoff. Set `GITORIAN_VERIFY_MOTION=stress` for long names and reduced motion at minimum window width. See [OAuth setup](../../../../docs/notion-oauth.md) for configuration.
