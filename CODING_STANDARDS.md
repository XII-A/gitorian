# Coding standards

Use Node from [`.nvmrc`](.nvmrc), pnpm from [`package.json`](package.json) and Git. [Setup and development profiles](docs/development.md#run-locally).

Read the conventions for the area you touch.

- [Renderer](docs/frontend.md) for UI.
- [Main process](src/main/README.md) for services, application work and native adapters. Read [storage](docs/database.md) for persistence.
- [Effect](docs/effect.md) for Effect code and tooling.
- [Testing](docs/testing.md) for test changes, runner selection and debugging.

## Before and during implementation

Define observable outcomes, including relevant failure, recovery and persistence cases. Write needed isolated tests first. Give each behavior one owning scenario at the module boundary. Preserve distinct outcomes when pruning.

Run the affected tests, e.g. `pnpm test tests/state-updates.test.ts`. For desktop behavior, use [verify-gitorian](.agents/skills/verify-gitorian/SKILL.md) and update affected entry points in its recipes. Use disposable profiles, fixture data and simulated providers. External publishing requires explicit authorization.

## Handoff

Require focused checks and affected journeys to pass. Report results and gaps. Before opening a PR, run [`pnpm verify:release`](docs/testing.md#final-revision-verification) on the final source. Require a passing run after the last edit.
