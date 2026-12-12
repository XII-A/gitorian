# Issues and triage

Use GitHub Issues in `XII-A/gitorian` for specs, tickets and requests. Keep request triage in Issues. Read the body, comments, labels and blockers before claiming work. Link child tickets as sub-issues and use blocked-by relationships for dependencies. Comment with the resolution before closing.

For a wayfinding map, label the parent `wayfinder:map` and its children `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling` or `wayfinder:task`. In map order, take the first open, unassigned child whose blockers are all closed. Assign yourself, record the result, close it and link the decision from the map.

## Triage labels

Use the role name as the GitHub label.

- `needs-triage` awaits maintainer evaluation.
- `needs-info` awaits the reporter.
- `ready-for-agent` can be implemented by an agent.
- `ready-for-human` needs human implementation.
- `wontfix` records a decision to decline.
