# Release description template

Write the description in [the draft notes](../.github/release-notes.md). The [release workflow](../.github/workflows/release.yml) copies them to GitHub.

## Writing rules

- Group changes under **New**, **Updates**, and **Fixes**, in that order. Omit empty sections.
- Keep at most six change bullets in total. Combine related changes and choose the changes that matter most to someone using the app.
- Write one short sentence per bullet using familiar words. Describe what someone can do or what works better.
- Keep implementation details, PR numbers, test results, and maintainer tasks in development documentation.
- End with supported machines and one installation instruction. Match the operating systems, architectures, and exact installer filenames to the release assets. Use the exact Windows installer name.
- Replace every placeholder and check each claim against the changes included in this version. Use the release title for the version number.

## Copy and fill in

```markdown
## New

- [New feature and what you can do with it.]

## Updates

- [What is easier, clearer, or faster.]

## Fixes

- [What now works correctly.]

## Supported machines and installation

[Operating system versions and machine architecture.]

Download and run `[installer filename]` from **Assets** below to install Gitorian.

See the [installation details](https://github.com/XII-A/gitorian#downloads) for unsigned installer warnings.
```

## Maintainer verification

From `main`, run [Verify exact draft assets](../.github/workflows/verify-draft-release.yml) with the unpublished tag after upload. The hosted Windows runner checks the attached installer against `SHA256SUMS` and the update feed, verifies installation, app version, Git activity and diffs, writing after restart, backup round-trip and uninstall. The driver refuses personal desktops and existing profiles.

Review the `exact-draft-verification` artifact, including the Windows version, screenshots, persisted writing and unchanged installer hash. Record any gaps under `.ai-docs/verification/`. Test provider integrations separately before claiming live verification. External publishing requires explicit authorization.

Publish the same verified draft manually. Never rebuild or replace tested assets. Keep verification evidence separate from the description. Draft downloads require repository write access. Do not grant it just to share an installer.
