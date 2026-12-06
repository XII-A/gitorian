# Issue tracker

Specs and tickets live in GitHub Issues for `XII-A/gitorian`. Use `--repo XII-A/gitorian` with the commands below.

- Publish a spec or ticket with `gh issue create --title <title> --body-file <file>`.
- Read a ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- List tickets with `gh issue list` and the relevant `--state` and `--label` filters.
- Add a child with `gh issue create --parent <parent>` or `gh issue edit <parent> --add-sub-issue <child>`.
- Record dependencies with `gh issue create --blocked-by <blockers>` or `gh issue edit <child> --add-blocked-by <blocker>`. A ticket is ready once every blocker is closed.
- Comment with `gh issue comment <number> --body-file <file>`. Apply or remove labels with `gh issue edit <number> --add-label <label>` or `--remove-label <label>`. Comment with the resolution before closing an issue.

## Pull requests as a triage surface

**PRs as a request surface: no.**

## Wayfinding operations

Keep the map in an issue labeled `wayfinder:map` and link its child tickets as sub-issues. Label children `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, or `wayfinder:task`. Pick the first open, unassigned child in map order with zero open blockers. Assign it to yourself when claiming it. Comment with the result, close it, and link the decision from the map.
