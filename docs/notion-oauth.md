# Notion connection

Local writing works without Notion. The [desktop connection](../src/main/notion-connection.ts) owns authorization, rotation and destination activation. [Notion content](../src/main/notion.ts) travels directly between the desktop and Notion. The [OAuth handler](../services/notion-oauth/src/handler.ts) serves both the local and Netlify adapters.

## Local development

Run `pnpm dev` for the [desktop and local adapter](development.md#run-locally) or `pnpm dev:oauth` for just the adapter. Without credentials the local adapter returns HTTP 503 with setup instructions. For a real connection, use a disposable workspace and a separate development registration.

1. Register `http://localhost:8788/callback` with Read, Insert and Update content capabilities. If changing `NOTION_OAUTH_PORT`, update the redirect too. For an HTTPS tunnel set `NOTION_OAUTH_ORIGIN` in the launching shell to its origin and register that origin's `/callback`.
2. Copy [the example](../services/notion-oauth/.env.example) to `services/notion-oauth/.env.local`. Set `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET` and a random `NOTION_STATE_SECRET` of at least 32 characters. Restart the launcher after edits. Keep secrets out of desktop builds, logs and screenshots.
3. In **Settings → Connections → Notion**, choose **Connect** and approve in the browser. Search by name, paste a page link or choose **Create a new page**. **Confirm** validates or creates the destination and saves it. External writes require explicit authorization.

## Protocol and recovery

| Route            | Contract                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `GET /health`    | Reports handler readiness without contacting Notion                                            |
| `GET /authorize` | Signs the loopback port, desktop nonce and SHA-256 verifier challenge into ten-minute state    |
| `GET /callback`  | Verifies state and returns a denial or encrypted grant to the exact loopback path              |
| `POST /token`    | Verifies the desktop proof and state-bound AES-GCM handoff, then exchanges the single-use code |
| `POST /refresh`  | Rotates the token pair using the server-held registration                                      |

The desktop listens on an ephemeral `127.0.0.1` port. Cancel, replacement, expiry and shutdown close the listener. Keep raw codes and credentials out of loopback URLs and the renderer. Disable caching, referrer propagation and request body or query logging. Refresh credentials pass through the helper without being stored.

- Unconfirmed credentials stay in memory. Closing Settings cancels unconfirmed setup. An explicit confirmation continues after close. Validate an existing page without falling back to creation.
- Before creation, persist non-secret, workspace-scoped intent in `notion-setup.json`. Recover a lost response only from a unique exact marker. Keep the checkpoint for retry until the destination commits. Cleanup failure cannot invalidate a successful save.
- Stage credentials in the inactive encrypted slot and commit its `credentialSlot` with the destination in SQLite. Preserve the previous destination on failure. Missing referenced credentials leave the account disconnected. Serialize rotation with activation and fence late responses after disconnect. Retry authentication once and reconcile uncertain writes.
- Keep ordinary requests on the version set by [HTTP](../src/main/http.ts) and private page preparation on its explicit version in [Notion](../src/main/notion.ts).

## Page discovery cache

Follow all cursors and group pages by parent before showing a new tree. `notion-pages.json` stores only metadata scoped by a hash of the token. Reuse fresh snapshots for five minutes. Show stale data immediately and refresh for the next open, keeping the current picker stable. Disconnect and restore clear the cache. Storage failure must leave setup usable.

## Verification

Run `pnpm test tests/notion-oauth.test.ts tests/notion-discovery-cache.test.ts` and [the Notion journey](../.agents/skills/verify-gitorian/features/connections.md#notion). Use `GITORIAN_VERIFY_MOTION=stress` for narrow and reduced-motion coverage. The journey simulates browser and provider responses. `pnpm smoke:dev-launch` checks delayed listener startup, redirect, isolated journal creation and shutdown. Neither verifies live credentials.

## Production setup and release deployment

1. Disable automatic Git production deploys for the Netlify project. Configure the three registration variables above and an exact HTTPS `NOTION_OAUTH_ORIGIN` without a trailing slash in the Functions runtime. Register `/callback` there for **Any workspace**. Rotating the state secret invalidates pending attempts.
2. Set the GitHub repository variable `NOTION_OAUTH_ORIGIN` to the same public origin. Release builds embed it as `MAIN_VITE_NOTION_OAUTH_ORIGIN`. The unpackaged launcher sets `GITORIAN_NOTION_OAUTH_ORIGIN`. Keep production client and state secrets exclusively in Netlify.
3. Allow release tags in the GitHub environment `notion-oauth-production`. Configure its deployment secrets `NETLIFY_SITE_ID` and `NETLIFY_AUTH_TOKEN`.
4. Publishing a stable release [deploys the tagged handler](../.github/workflows/deploy-notion-oauth.yml) after ancestry, version, static and protocol checks. Review the health check and preserve compatibility with installed versions. Drafts and prereleases do not deploy.
5. To retry, run **Deploy Notion OAuth** on `main` with the published stable tag. For a landing-page-only update, supply `landing_ref` as a full SHA merged into `main`. Only [public assets](../services/notion-oauth/public) come from that SHA.
