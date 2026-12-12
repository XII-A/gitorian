# Effect

Use installed Effect v3. The upstream main branch targets v4. For matching source and examples, run `pnpm effect:reference` and search `.reference/effect/packages/effect/{src,test,dtslint}` with `rg --no-ignore`. This checkout is optional and read-only. When upgrading, align both workspace dependencies with the version and commit in [the fetcher](../tools/effect-reference.mjs).

## Operations

- Return a named `Effect.fn` from public service operations. Compose with `yield*` in `Effect.gen` and terminate failures with `return yield* Effect.fail(error)`. Execute at the [owning runtime](../src/main/README.md) or fixture boundary.
- Use `Effect.tryPromise` for native promises and `Effect.try` for throwing synchronous work. Map errors at the adapter. `Effect.sync` treats throws as defects and returned promises as values.
- Preserve named failure unions, causes and interruption. Acquire resources with scoped Layers and finalizers. Keep pure formatting, parsing, Zod validation and synchronous SQLite internals in ordinary TypeScript.

## Diagnostics

`pnpm typecheck` runs the pinned native compiler with Effect diagnostics. In VS Code, select the workspace TypeScript 5 SDK for the language service. Preview fixes with `pnpm exec effect-language-service quickfixes --project tsconfig.json`.

The nested-Effect suggestion conflicts with registration returning a completion Effect after unlocking. Native adapters normalize broad errors at their boundaries. Keep correctness diagnostics enabled. For diagnostic changes, show that a disposable discarded Effect fails typecheck and removing it restores success. Save output in `.ai-docs/verification/`. For compiler or lint upgrades, run the [checks](testing.md), build and exercise affected Electron journeys.
