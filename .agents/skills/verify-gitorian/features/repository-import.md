# Repository import

Use Settings → Repositories → Add repositories from folder. Test a single checkout and a parent with duplicate names, a tracked repository, a stopped one and an invalid folder.

- Discovery stays read-only until confirmation. Tracked rows are disabled. Deselecting all disables import. Filter, toggle a hidden selection, clear search and check selection and focus. Cancel and Escape must leave tracking unchanged.
- Import only selected projects. Verify progress, readable partial failures and recovery from an unavailable folder. Reopen and check each selected repository exists once, stopped identity and history were retained and exclusions stayed absent. Check long paths at minimum window width and with reduced motion.
- Stop during acquisition. New Git work should stop and committed work remain. Oversized discovery should offer a narrower folder with explicit partial results. Check [provider assignment](connections.md) separately.

`pnpm smoke` exercises desktop discovery. `pnpm smoke:acquisition` checks typing during a 24-repository import and opening a real diff. `pnpm smoke:week-history` checks progress and retry. Use `pnpm smoke:import-stress` for a separate large Git import. Settings, acquisition and HTTP tests cover selection, cancellation and request budgets.
