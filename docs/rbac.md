# Roles & Permissions

Model: **role × module × action**, plus a **scope** (`own` / `all`) for record-level access. Pattern taken from DOJ-BE (`role_detail` × `portal_page`) and DOJ-FE (CASL ability from a compact map).

## Actions
`list` · `view` · `create` · `update` · `delete` · `export` · `publish` · `assign`

Compact client map (sent at login and on refresh), same idea as DOJ-FE: `{"leads": "l_v_c_u_a", "packages": "l_v"}` with letters `l v c u d x p a`. Scope is sent alongside: `{"leads": "own"}`.

## Modules (initial)
`dashboard`, `leads`, `quotes`, `customers`, `tasks`, `suppliers`, `packages`, `destinations`, `activities`, `hotels`, `policies`, `site_content`, `media`, `users`, `roles`, `audit_log`, `settings`.
New modules (bookings, payments, suppliers, agents) are added as rows — no code change to the permission engine.

## Launch matrix

| Module | Super Admin | Admin/Manager | Sales Executive | Content Editor |
|---|---|---|---|---|
| dashboard | all | all | own numbers | — |
| leads | all | all + assign + export | list/view/create/update **own** | — |
| quotes | all | all | list/view/create/update **own** | — |
| customers | all | all | list/view/create/update **own** | — |
| tasks | all | all + assign | list/view/create/update/delete **own** | list/view/create/update/delete **own** |
| suppliers | all | all (incl. export) | list/view/create/update | — |
| packages | all | all + publish | list/view | list/view/create/update/publish |
| destinations / activities / hotels | all | all | list/view | all except delete |
| policies | all | all | view | view/update |
| site_content | all | all + publish | — | all + publish |
| media | all | all | list/view/create | all |
| users / roles | all | list/view users | — | — |
| audit_log | all | list/view | — | — |
| settings | all | view | — | — |

`suppliers:view` also controls whether quotes include **Your cost / Margin** (`cost_paise`, `margin_paise`, `cost_source`, `selling_paise` are omitted from the JSON without it). New modules are added by the round-2 Alembic revision (existing permission rows are never changed) and by `seeds.run` for roles that lack a row for them.

Super Admin is a system role that bypasses checks but is still audited. Roles reserved for later: Operations, Accounts, B2B Agent, Customer.

## Enforcement

- **API (authoritative):** `Depends(require(module, action))` on every `/v1` route; services receive `scope` and filter queries (`assigned_to = current_user` when `own`). 404 (not 403) for records outside scope, to avoid leaking existence.
- **ERP (UX only):** CASL ability hides menu items, buttons and columns; route guards redirect. Never trusted for security.
- **Public API:** `/public/*` routes are unauthenticated, read-only for published content, plus rate-limited `POST /public/enquiries`.

## Tokens

- Access JWT: 15 min, claims `sub`, `jti`, `roles`, `perm_ver` (bumps when a role's permissions change → client refetches map).
- Refresh: opaque random token, hash stored in `refresh_token`, 7 days (30 with "remember me"), httpOnly Secure SameSite=Lax cookie scoped to `/v1/auth`. Rotated on every use; reuse of a rotated token revokes the whole family and forces login.
- Logout revokes the family. Disabling a user revokes all families.
