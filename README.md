# Apexora Holidays — Website + ERP

Premium travel website, interactive itinerary map, auto-generated itinerary PDFs, and a role-based ERP for leads, quotes, packages and website content.

| App | Folder | Local URL |
|---|---|---|
| Public website (Next.js 16) | `apps/web` | http://localhost:3000 |
| ERP (Next.js 16 + shadcn-style UI) | `apps/erp` | http://localhost:3001 |
| API (FastAPI + PostgreSQL) | `services/api` | http://localhost:8000/docs |

## First run on Windows
```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1   # checks tools, installs everything, creates DB, seeds sample data
npm run dev                                           # starts API, website and ERP together
```
Needs Node.js 20+, Python 3.12, and Docker Desktop (for local PostgreSQL + Mailpit). Without Docker, put a Neon/Postgres URL in `services/api/.env`.

ERP login after seeding: `admin@apexoraholidays.com` / `ChangeMe@123` — change it under ERP › Users.

## Everyday commands
| Command | What it does |
|---|---|
| `npm run dev` | API :8000 + website :3000 + ERP :3001 |
| `npm run db:migrate` | apply database migrations |
| `npm run db:seed` | (re)seed roles, destinations, policies, sample packages — safe to repeat |
| `npm run test:api` | API test suite (auth, permissions, pricing, enquiry → quote) |
| `npm run gen:types` | regenerate TypeScript API types (API must be running) |
| `npm run build` | production build of website and ERP |

## How the pieces fit
- Visitors browse packages, customise (hotel class, travellers, add-ons), see the route on the map and get a **live price** from the API.
- **Enquire / Download PDF** → creates customer + lead + quote snapshot → the PDF is the website's `/print/quote/<token>` page printed by headless Chromium.
- Staff work leads in the ERP (pipeline, follow-ups, notes), build new quote versions, regenerate PDFs and send them by email/WhatsApp.
- Packages, destinations, homepage sections, testimonials, FAQs, banners, policies and company details are all edited in the ERP; publishing refreshes the website.

## Deploying for ₹0
1. **Database:** create a free Neon project → copy the connection string as `postgresql+psycopg://…?sslmode=require`.
2. **API:** Render › New › Blueprint → this repo (`render.yaml`). Fill the secrets. Then in Render Shell: `python -m seeds.run --with-samples`.
3. **Website:** Vercel › New project → root `apps/web`. Env: `NEXT_PUBLIC_API_URL`, `API_URL`, `NEXT_PUBLIC_SITE_URL`, `REVALIDATE_SECRET`.
4. **ERP:** Vercel › New project → root `apps/erp`. Env: `API_URL` (Render URL), `NEXT_PUBLIC_WEB_URL`.
5. Add both Vercel URLs to the API's `CORS_ORIGINS`, `WEB_URL`, `ERP_URL`. Buy the domain last and point it at Vercel.

Render's free tier sleeps after ~15 minutes idle (first request then takes ~30–60 s); upgrade to the Starter plan before running ads.

## Docs
- `PLAN.md` — scope, requirements traceability, timeline, build status
- `AGENTS.md` — handbook for coding agents and developers; `agents/` — backend-api, web-frontend, erp-frontend, qa-reviewer (`install-agents.ps1` copies them into `.claude/agents/`)
- `docs/` — data model, roles & permissions, API contract, PDF spec, research summary
