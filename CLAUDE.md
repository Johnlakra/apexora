# CLAUDE.md

Follow `AGENTS.md` (handbook) and `PLAN.md` (scope + timeline). Specs live in `docs/`.

Delegate by area:
- `services/api/**` → `backend-api` agent
- `apps/web/**` → `web-frontend` agent
- `apps/erp/**` → `erp-frontend` agent
- before marking any feature done → `qa-reviewer` agent (and `ux-reviewer` for UI changes)

Order for any feature that spans layers: backend-api (model → endpoint → OpenAPI) → `npm run gen:types` → web-frontend / erp-frontend in parallel → qa-reviewer.
