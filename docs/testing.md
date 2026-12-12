# Testing

Use the [pinned toolchain](development.md#run-locally). Run from the root. Start with one file and keep watch mode open while editing. Save the full gate for handoff or cross-cutting work.

| Goal                                                 | Command                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| One file                                             | `pnpm test tests/state-updates.test.ts`                                  |
| One scenario                                         | `pnpm test tests/git.test.ts -t "first-parent"`                          |
| Repeat on edits                                      | `pnpm test:watch tests/hub.test.ts`                                      |
| All Vitest scenarios                                 | `pnpm test`                                                              |
| Typecheck, lint, format and test as in Windows PR CI | `pnpm check`                                                             |
| Desktop interaction                                  | [Select a journey](../.agents/skills/verify-gitorian/features/README.md) |
| Pre-PR checks and production builds                  | `pnpm verify:release`                                                    |

Run `pnpm verify --help` to list managed desktop journeys. Vitest keeps test files isolated. It bundles the real SQLite worker only when imported and tracks its source dependencies in watch mode. Changes to SQL migrations trigger a rerun.

## Choose the smallest fixture

Extend the scenario that owns the behavior. Use independent expectations at the public boundary. Avoid assertions about private helper calls, fixture details, DOM structure or object identity. Parameterize distinct failure modes, keep recovery and durable side effects in the same scenario and measure performance with realistic loads. Prefer application signals to delays. Oxlint enforces Landmines rules, including strict HTTP interception.

- For pure logic, use plain values or [activity fixtures](../tests/hub-fixtures.ts). Renderer scheduling tests can record commands at the IPC boundary.
- For storage, use a real `JournalDatabase` with a temporary path. Prefer focused reads over exporting the whole journal. For services, [fixtures](../tests/fixtures.ts) supply a journal, a remote-only workspace or a Git checkout. Close each in `finally`.
- For provider contracts, use [Effect fixtures](../tests/effect-fixtures.ts) and strict MSW or an injected transport. Never use personal credentials.
- For native input, clipboard, preload, rendering or focus, follow [verify-gitorian](../.agents/skills/verify-gitorian/SKILL.md). Large Git imports and Windows process termination have dedicated `pnpm smoke:import-stress` and `pnpm smoke:recovery-termination` commands.

## Final-revision verification

`pnpm verify:release` runs checks, then compiles Electron and the OAuth service with `CI=1`. It stops on failure or source changes. Require a passing run after the last edit. The printed `.ai-docs/verification/release/<run>/run.json` records HEAD, a hash of tracked and nonignored untracked contents, commands, timings and exits.

`pnpm build`, `pnpm build:compile` and `pnpm verify:release` share a checkout lock. If interrupted, inspect the reported owner and its descendants. Only after they exit, remove that checkout's exact `.ai-docs/verification/checkout.lock` directory.
