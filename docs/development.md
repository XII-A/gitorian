# Developing Gitorian

## Run locally

Use Git, [Node 24.16.0](../.nvmrc) and [pnpm 10.24.0](../package.json). Check `node -v` and `pnpm exec node -v` in the shell that will run the tests. Node 22 is below the project’s required version.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Install on a fresh checkout or after dependency changes. `pnpm dev` watches main, preload and renderer. It starts [local Notion OAuth](notion-oauth.md#local-development) on port 8788 first. Missing credentials leave Notion unavailable and the rest of the desktop usable.

The launcher defaults to `.ai-docs/development-profile/`. Set `GITORIAN_DEV_PROFILE` to an absolute disposable directory for a fresh journal. Never use personal data for verification. A direct `pnpm start` previews the compiled app without the launcher. Create and set a disposable profile first and clear `ELECTRON_RUN_AS_NODE` in agent shells.

Start with [focused tests](testing.md). For launcher changes, run `pnpm smoke:dev-launch` and `pnpm smoke:dev-reload`. The launch check writes development builds to `out/`. Finish it before compiling production journeys.

## Build and package

- `pnpm build` typechecks and compiles Electron and OAuth. After a successful `pnpm check` on the same revision, `pnpm build:compile` runs just the two compilers.
- `pnpm package:dir` builds an unpacked app. `pnpm package` builds an installer in `release/`. Build on the target OS and test the actual package after dependency or file-filter changes.
- Place bundled renderer libraries in `devDependencies` and externalized main, preload and worker packages, including Sharp, in `dependencies`. Keep the lockfile in sync. Ship native binaries, locales, migrations and the generated renderer license notices. Exclude source maps.
- After replacing [the icon source](../resources/icon.svg) from [Paper](https://app.paper.design/file/01M5S7QJ9BJRNKDCTRHEA0E1CF), run `pnpm icons` and include the PNG, ICO and ICNS outputs.

## Releasing and repository protection

[Windows CI](../.github/workflows/ci.yml) runs `pnpm check` on PRs into `main`, `release` and `release/**`. Run [release verification](testing.md#final-revision-verification) locally before opening a PR.

1. Prepare [release notes](release-notes.md) in [the draft description](../.github/release-notes.md). Merge the version bump into `main`.
2. A maintainer pushes a new `vMAJOR.MINOR.PATCH` tag matching `package.json` on that commit. [Draft Windows release](../.github/workflows/release.yml) checks and builds the unsigned Windows x64 installer, update feed, blockmap and checksums. For infrastructure failures, rerun the workflow on `main` with the existing tag.
3. [Verify the exact draft assets](release-notes.md#maintainer-verification) before manual publication. Use a new version for fixes. Never move a tag or replace tested assets. Publishing a stable release also [deploys the shared OAuth service](notion-oauth.md#production-setup-and-release-deployment).

Keep write access limited. For branch and tag rules, review [the protection script](../.github/configure-protection.ps1) using PowerShell and an authenticated owner account. Running it without arguments previews the rules. `-Apply` changes them. It requires GitHub CLI and a successful **CI checks** run.
