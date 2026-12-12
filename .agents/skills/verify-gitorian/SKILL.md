---
name: verify-gitorian
description: Verify changed Gitorian desktop behavior in Electron with an isolated profile and recorded evidence.
---

# Verify Gitorian

1. Choose the affected [entry points](features/README.md). Define the expected UI and persisted effects. Use a disposable journal, adding real fixture repositories only for Git behavior. Simulate providers. External publishing requires explicit authorization.
2. For manual review, set `GITORIAN_DEV_PROFILE` to a fresh temporary directory and run `pnpm dev`. For compiled journeys, build once per source revision with `pnpm build` or reuse a current successful [release build](../../../docs/testing.md#final-revision-verification). Each `pnpm verify <journey>` runs the build doctor itself.
3. Drive the affected controls in Electron. Check relevant native input, keyboard selection, cancellation, editing, clipboard and focus. Distinguish seeded conditions, reloads and actual restarts. Verify durable changes after reopening or by reading the closed fixture database.
4. Exit owned processes, remove scratch profiles and keep reproducible evidence under `.ai-docs/verification/`. Record commands, fixtures, actions, results and gaps. For managed journeys require exit zero and `passed`, `cleanup.removed` and `evidenceRetained` in the printed `run.json`.
