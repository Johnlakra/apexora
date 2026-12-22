# AGENTS.md — Apexora Holidays (website + ERP)

Read this first. It is the shared handbook for every coding agent (Claude Code sub-agents in `agents/` → installed to `.claude/agents/` by `install-agents.ps1`, Antigravity, Codex) and for humans.

## Product
Premium travel website + ERP for Apexora Holidays (India-based; international + domestic packages). Full plan: `PLAN.md`. Requirements traceability: `PLAN.md §2a`. Specs: `docs/`.

## Repo map
| Path | Owner agent | Stack |
|---|---|---|
| `services/api` | `backend-api` | FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, PostgreSQL, Playwright |
| `apps/web` | `web-frontend` | Next.js 16 App Router, TS, Tailwind v4, GSAP + Lenis, MapLibre GL |
| `apps/erp` | `erp-frontend` | Next.js 16 App Router, TS, Tailwind v4 + shadcn/ui, TanStack Table, CASL, TanStack Query, react-hook-form + zod |
| `packages/shared` | backend writes OpenAPI, frontends regenerate | generated API types, brand tokens, pricing helpers |
| whole repo | `qa-reviewer` | review, tests, security, performance |
| whole repo | `ux-reviewer` | ease of use for Ankita (one-person operator) and visitors |

## Golden rules
1. **The API is the source of truth.** Prices, permissions and quote snapshots are computed and enforced server-side. Front-ends may preview, never decide.
2. **Contract first.** Any API change → update `docs/api-contract.md`, regenerate `packages/shared/api-types.ts` (`npm run gen:types`), then build UI against it.
3. **Every ERP route is permissioned** with `require(module, action)` and scope (`own`/`all`). New module = new row in `module` + seed in `role_permission` + menu entry with CASL check.
4. **Every write is audited** (`audit_log`).
5. **Money is integer paise.** Format with `formatINR()` from `packages/shared`.
6. **Content is data.** Nothing a non-developer may want to change (text, images, sections, policies, contact details) is hard-coded in `apps/web`; it comes from `/public/*`.
7. **No copying competitors' text** (ORN etc.). Structure yes, wording no.
8. **Brand tokens only:** night `#000E25`, navy `#0A1F44`, navy2 `#13305F`, gold `#C9A45C`, gold2 `#E7CF9A`, ivory `#FBF7EE`, sand `#F2EADB`, ink `#0D1B33`; fonts Cormorant Garamond (display) + Lato (body).
9. **Windows-first dev:** scripts must run in PowerShell and Git Bash; no bash-only tooling in `package.json` scripts.
10. Small PRs/commits per feature; never commit `.env`, keys or `serviceAccountKey.json`-style files.

## Commands (after scaffold)
```
setup.ps1                 # one-time: checks Node 20+, Python 3.12, Docker; installs deps; creates .env files; runs migrations + seed
docker compose -f infra/docker-compose.yml up -d   # Postgres 16 + Mailpit
npm run dev               # web :3000, erp :3001, api :8000 (concurrently)
npm run gen:types         # OpenAPI → packages/shared/api-types.ts
npm run test              # api pytest + web/erp vitest + playwright e2e
```

## Definition of done (every feature)
- API: model + Alembic migration + schema + service + endpoint + permission + audit + pytest.
- UI: loading/empty/error states, mobile layout, keyboard focus, permission-aware.
- Docs updated if the contract or data model changed.
- `qa-reviewer` has passed it.

## Patterns inherited from DOJ-BE / DOJ-FE
- API layering: `endpoints/` (HTTP + deps) → `core/` (services) → `models/` → `schemas/`; endpoints auto-mounted by a `pkgutil` router.
- RBAC matrix role × module × actions; compact permission map to the client; CASL `<Can>` in the ERP; axios interceptor with refresh queue.
- Improvements over DOJ (do not regress): reject revoked/reused refresh tokens, check user status every request, refresh token in httpOnly cookie, permission cache, audit log.
