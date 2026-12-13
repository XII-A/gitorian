# Repository import

Use Settings → Repositories → Add repositories from folder. Test a single checkout and a parent with duplicate names, a tracked repository, a stopped one and an invalid folder.

- Open a repository and toggle tracking. Check that focus stays on the switch. Back and Escape return to the same row, search and scroll position. Filter the repository out, clear search and verify the pending edit. The pending change stays on the original row. Verify the Tracked and Stopped groups after saving and reopening, including how duplicate names are distinguished.
- The import dialog opens above Settings and traps focus. Discovery stays read-only until confirmation. Tracked rows are disabled. Clearing Select all disables import. Filter, toggle Select matches and check that hidden rows keep their selection. Change folders and verify a fresh selection. Cancel and Escape must leave tracking unchanged.
- Import only selected projects. Verify progress, a short toast for a partial failure, Alt+T reaching Review, Review and Skipped folders opening the same list of paths and recovery from an unavailable folder. Reopen and check each selected repository exists once, stopped identity and history were retained and exclusions stayed absent. Check long paths at minimum window width and with reduced motion.
- Stop during acquisition. New Git work should stop and committed work remain. Oversized discovery should offer a narrower folder with explicit partial results. Check [provider assignment](connections.md) separately.

`pnpm smoke` exercises desktop discovery. `pnpm smoke:acquisition` checks typing during a 24-repository import and opening a real diff. `pnpm smoke:week-history` checks progress and retry. Use `pnpm smoke:import-stress` for a separate large Git import. Settings, acquisition and HTTP tests cover selection, cancellation and request budgets.
