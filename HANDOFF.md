# Handoff — Round 2 (updated 22 Dec 2026)

Spec: `PLAN.md §15` (R24–R35) · brochure: `docs/brochure-spec.md` · API: `docs/api-contract.md` › "Round 2 additions".
New agent: `ux-reviewer` (`agents/` + `.claude/agents/`).

## Status
Committed on `main` (22 Dec 2026, not pushed). Verified on 22 Dec 2026 with Postgres in Docker:
- API: **73 tests pass** against Postgres (`pytest -q`); migration `b7c4e2a91d50` upgrades, downgrades and re-upgrades cleanly; seeds run.
- Real API smoke (13/13): login, site health, **live Cloudinary upload → served from res.cloudinary.com → delete by public_id**,
  disguised SVG rejected (415), 4 parallel enquiries with one Idempotency-Key → 1 lead, draft preview token + tampered token 404.
- Website in a browser against the real API: submit button locks on first click; 4 clicks on a slowed network → 1 request, 1 lead;
  brochure page renders and PNG download works (~750 KB).
- `apps/web` typecheck + build pass (API up and API offline); `apps/erp` build + typecheck pass.

| Req | What | State |
|---|---|---|
| R24 | Cloudinary storage (CYD pattern), batch upload, tags, delete by public_id, SVG blocked, magic-byte sniffing, size caps, prod refuses local disk | Done |
| R25 | Double-submit: sync lock + spinner + "still working" on web & ERP; Idempotency-Key on API (enquiries, ERP creates, quotes); repeat folding with advisory lock | Done |
| R26 | Special offers (badge + dates), `/offers`, offers section, Offer card in ERP | Done |
| R27 | `/fixed-departures` (web), Fixed departures screen (ERP), seats edited only via PATCH | Done |
| R28 | Reviews with trip photos, `/reviews`, Traveller moments gallery, site-health banner | Done |
| R29 | One-image brochure (post/story/A4), generate or upload own, OpenGraph previews | Done |
| R30 | Suppliers, supplier rates per lead, cost/selling/margin, B2B/B2C, CSV export | Done |
| R31 | Reminders (quick-add, `N`, due-now toast, Reminders page), follow-up synced from reminders | Done |
| R32 | Private custom trips from a lead → editor banner → quote | Done |
| R33 | "Ready for launch" checklist | Done |
| R34 | Price font everywhere | Done |
| R35 | UX review fixes (lead page reorder, nav regroup, unsaved guards incl. browser Back, inline required-field errors, mobile, cold-start messages) | Done |
| — | Staff preview of draft/private brochures (signed 30-min token, `GET /v1/packages/{id}/preview-token` → `/brochure/{slug}?preview=…`, noindex, download-only toolbar) | Done |
| — | Build-time fix: an API outage during `next build` can no longer bake a 404 for a real package/destination (prerender only slugs that answer 200; rest render on demand) | Done |
| QA | All 22 findings fixed (quote-token leak, SVG XSS, CSV injection, upload memory, seat overwrite, 404-on-cold-start…) | Done |

## Not verified yet
- ERP was not clicked through in a browser this round (my script stopped at the New-lead dialog selector). Check by hand:
  Back on a package with unsaved changes (Stay / Leave / Save & leave; after save one Back leaves); create a new package then Back once;
  "Preview brochure" on a draft opens the preview tab; empty required fields show inline messages.
- Quote → PDF (Playwright) was not run end-to-end this round (covered by API tests only).
- `qa-reviewer` / `ux-reviewer` were **not** re-run after this round (skipped on request).
- No Lighthouse run.

Local services: `docker compose -f infra/docker-compose.yml up -d` (Postgres `apexora` + `apexora_test`, Mailpit),
then `cd services/api; .venv\Scripts\python -m pytest -q`.

## Before deploying (John)
1. Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (optional `CLOUDINARY_FOLDER=apexora`) in `services/api/.env` and on Render. Never commit them. Without them production refuses uploads. (Local `services/api/.env` already has them.)
2. Vercel (web): `NEXT_PUBLIC_SITE_URL=https://<domain>` — the production build fails without it (brochure links/sitemap would say localhost).
3. Vercel (ERP): the web URL env used by `apps/erp/lib/utils.ts` (`WEB_URL`) must point at the live site, or brochure links shared from the ERP point to localhost.
4. Render: `REVALIDATE_SECRET` and `WEB_URL` must match the web app, or ERP edits take up to 5 min to show. Check `GET /v1/site/health`.
5. Run `alembic upgrade head` on Neon (adds the round-2 tables, columns and permissions).
6. Regenerate types after any API change. The API needs a DB to boot, so `npm run gen:types` (which hits :8000) won't work offline; use:
   ```
   cd services/api; .venv\Scripts\python -c "import json,sys; from main import app; json.dump(app.openapi(), open(sys.argv[1],'w'))" ..\..\openapi.json
   cd ..\..; npx openapi-typescript openapi.json -o packages/shared/src/api-types.ts
   ```

## Known decisions / behaviour to tell Ankita
- When an offer expires the badge disappears but the discounted price stays until she edits pricing.
- Sales Executives can see margins but cannot create custom trips (no `packages:create`).
- To give a retried enquiry the same itinerary link, the response (incl. quote token) is kept 24 h in `idempotency_record`.
- Supplier destination filter lists only destinations from the Destinations library; search still finds others.

## Pending / next
1. Manual ERP click-through listed under "Not verified yet".
2. Re-run `qa-reviewer` and `ux-reviewer` on the round-2 + preview changes.
3. Push `main` and deploy (steps above), then one live check: enquiry → lead, Cloudinary upload, publish → site refresh.
4. ERP: no real map picker for stops (city lookup + coordinates under "Advanced").
5. Static pages using `getPage` (/, /about, …) still render empty sections for up to 5 min if the API is down during the build (no 404). Making `getPage` strict would fail the build instead — decide.
6. Back guard gap: a plain `router.push` (not `guardedPush`) while dirty leaves an extra history entry (Back needed twice).
7. ERP has no unit-test runner (vitest) — the new hooks are untested.
8. Not run: full site screenshot suite, Lighthouse mobile.
9. Clean up the two test packages "Europe test" / "test" in the ERP (created by the old double-click bug).
