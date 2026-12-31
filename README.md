# Kanglei Central Control Panel

React + TypeScript frontend and an Express/PostgreSQL API foundation for the Kanglei administration workspace.

## Local setup

1. Install Node.js 20+ and PostgreSQL 14+.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL`, a random `SESSION_SECRET` (32+ characters), `FOUNDER_EMAIL`, and `INITIAL_ADMIN_PASSWORD` (16+ characters). Supply the initial password through a deployment secret manager; do not commit it to source control.
3. Install packages with `npm install`.
4. Start the frontend and API with `npm run dev:all`.
5. Build with `npm run build`.

The API initializes its schema and creates the Founder account on its first startup. The configured initial password is bcrypt-hashed before storage; an existing account's password is not overwritten on later startups. Sessions are stored in PostgreSQL and use HttpOnly, SameSite cookies with an eight-hour expiry.

Founder sign-in uses the configured Founder password without asking for an email; the API resolves the Founder identity server-side. Administrators can use the email sign-in option on the login screen.

Authenticated administrators can change their password from Settings → Security by confirming the current password and setting a new password of at least 16 characters. Other active sessions for that account are invalidated. Email-based recovery is not available until a verified mail delivery integration is configured.

The Customization Studio entry points are currently hidden. Existing saved layouts and preferences are retained and continue to apply; no customization records are deleted.

Deploy behind HTTPS and route the same-origin `/api` path to the API service. Keep `SESSION_SECRET` and `INITIAL_ADMIN_PASSWORD` in the deployment secret manager, restrict PostgreSQL network access, and rotate the session secret and administrator password using an approved operational process.

## Data integrity and integration boundary

Website records are stored in PostgreSQL. Adding a URL does **not** connect to that website, its database, users, servers, analytics, or financial systems. The website overview's aggregate user count and month-by-month registrations are manually reported central metrics; changing them does not update individual user records or a remote platform. User directory results are read from `platform_users`, which is empty until a vetted server-side connector is implemented and explicitly authorized. User edits update only the central directory record; they are not written back to a remote platform. Monthly revenue and investment amounts, transaction counts, and registrations can be manually entered per website and month, with an audit history. Revenue and investment totals are grouped by their stored currency without exchange-rate conversion; transaction and registration totals are summed. Manual reports are not imported or synchronized platform data.

The current API intentionally provides no arbitrary remote server control, credential entry in the browser, or generic credential forwarding. Production integrations need a reviewed, provider-specific server-side adapter, narrowly scoped permissions, secret storage/rotation, sync auditing, and source-health reporting before they can expose live data or actions. Administrator invitations, password recovery email delivery, TOTP enrollment, and production connector management also require deployment integrations and are not represented as complete here.

Administrators are denied by default: their `allowed_site_ids` and `permissions` columns start empty. Monthly revenue, investment, and transaction fields require `finance:read` / `finance:write`; monthly registration fields require `users:read` / `users:write`, with website scopes enforced by the API. The Founder account is bootstrapped from environment secrets. `requirePermission` and per-site filtering are enforced on the API, not trusted to the React client.

## Customization studio

Workspace configurations are validated server-side and stored as PostgreSQL JSONB records scoped to the signed-in administrator and workspace key. The Founder global workspace, administrator-owned custom workspaces, and individual website workspaces have distinct records. Website filter IDs are checked against the administrator's assigned sites before saving. Global Founder configuration cannot be written by another administrator. Each update keeps up to 20 prior snapshots for restore; custom workspace removal deletes its saved configuration and history in one transaction. The studio supports draggable/reorderable widgets, visibility and size, layouts/presets, themes, navigation groups and shortcuts, preferences, workspace filters, reset, duplication, and debounced plus explicit saves.

## Current API surface

- `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout`, `PATCH /api/auth/password`
- `GET /api/auth/activity` (requires `security:read`)
- `GET /api/sites`, `POST /api/sites`, `PATCH /api/sites/:id`, `DELETE /api/sites/:id`
- `GET /api/users`, `PATCH /api/users/:id` (requires `users:write` and site scope)
- `GET|PUT /api/customization/:workspaceKey`, `GET /api/customization/:workspaceKey/history`
- `GET|POST /api/workspaces`, `PATCH|DELETE /api/workspaces/:workspaceKey`

In this initial scaffold, interactive website records and protected reads are available to the Founder. Platform-specific syncing and operational actions remain disabled until a provider connector and its exact access scopes are implemented.
# dashboard
# dash
# dash
# kangleipvtltd
