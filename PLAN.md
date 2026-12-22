# Apexora Holidays — Website + ERP Build Plan

> Status: **APPROVED 20 Dec 2026** — PostgreSQL, shadcn/ui for the ERP, Render + Neon free tiers. Build in progress.
> Target: public site + ERP live for **1 January 2027** (MVP), more modules in Q1 2027.

---

## 1. What we are building (in one paragraph)

A premium, award-style travel website for **Apexora Holidays** (India-based, selling international + domestic packages, ground services handled abroad by DMCs) and an **ERP** behind it. Visitors browse destinations and packages, see their whole route on an **interactive map**, customise a package (hotel class, optional activities, travellers, dates) with a **live price**, then enquire or download a **branded itinerary PDF** built from exactly what they picked. Every enquiry lands in the ERP as a **lead** with its **quote**, which sales staff work through a pipeline, edit, re-issue as a new PDF version and send on WhatsApp/email. Content staff manage **all packages and website content from the ERP** — no code changes to update the site. Everything is **role-based** so new staff, new modules (bookings, payments, B2B agents) and new roles slot in later.

## 2. Inputs this plan is based on

| Input | What it gave us |
|---|---|
| Call transcript (Ankita ↔ John, 13 Dec) | ERP-type site (not static); online booking later, payment later; PDF generator where only destination + itinerary change and company info/T&C/cancellation stay fixed; "maximum package" per destination where items are removed/added and price updates; activity categories, hotel 3★/4★/5★; packages under "Where will you go next"; brand = Champagne Gold, Midnight Blue, Ivory; go live ~1 Jan; Char Dham is the first big season; zero budget for now (host free, buy domain at the end) |
| Reference PDFs (ORN "Grand Tour of Europe", "Vietnam Grand Discovery") | Exact PDF section structure → `docs/pdf-spec.md` |
| WhatsApp links | ORN + Nexus DMC (main focus), Thomas Cook, Apextion, WanderOn, Thrillophilia |
| Destination list | Intl: Thailand, Dubai, Singapore, Malaysia, Vietnam, Bali, Europe & UK, Japan · Domestic: Kerala, Goa, Rajasthan, Kashmir, Himachal, Northeast, Uttarakhand (Char Dham, Tungnath) |
| Existing prototype artifact | Design language: Cormorant Garamond + Lato, `#000E25` night, `#0A1F44` navy, `#C9A45C` gold, `#E7CF9A` light gold, `#FBF7EE` ivory; preloader, pinned destination gallery, price builder |
| DOJ-BE / DOJ-FE / S-CUBE / S-CUBE-API | Auth + RBAC pattern to reuse (see §6) |
| Research report | Competitive teardown, map + PDF stack, Indian-market practices → `docs/research-summary.md` |

## 2a. Requirements → what gets built (traceability)

Every requirement from the call, from John's brief and from the research, and where it lives. "Research change" marks where the research changed the original idea.

| # | Requirement (source) | Built as | Phase |
|---|---|---|---|
| R1 | Interactive, premium, "international brand" site, not a cheap one (call) | `apps/web` from the prototype's design language; Lenis + GSAP chapters, pinned destination gallery, view transitions, one signature moment (route line drawing on scroll); Lighthouse ≥ 90 | MVP |
| R2 | Champagne Gold, Midnight Blue, Ivory main theme; gold variant for some packages (call) | Design tokens in `packages/shared/brand.ts`; per-package `accent` field (navy or gold) | MVP |
| R3 | Packages under "Where will you go next"; click → full itinerary opens (call) | Homepage destination rail → destination page → package detail with full day-by-day | MVP |
| R4 | 15 destinations — 8 international, 7 domestic incl. Char Dham & Tungnath (John) | Seeded `destination` rows; one hero package each; Char Dham + Tungnath landing | MVP |
| R5 | Look at Thomas Cook, Apextion, WanderOn, ORN, Thrillophilia, Nexus; main focus ORN + Nexus (WhatsApp) | ORN: package page order, price framing, route strings, meals/Jain/Hindi tour manager facts, hold policy, PDF structure. Nexus: role separation, quote builder, agent portal later. Thrillophilia: "Request callback" on every card. WanderOn: departure calendar, staged payments without EMI. Thomas Cook: named guarantee bundle → "Apexora Assurance" | MVP / P2 / P3 |
| R6 | **Research change:** ORN hides itineraries behind signup | Apexora shows everything openly (SEO + trust for a new brand); leads come from Enquire / WhatsApp / "Download my PDF" | MVP |
| R7 | ERP to manage everything coming in, all requests (John, call) | Leads inbox + pipeline + follow-ups + activity timeline + assignment + dashboard | MVP |
| R8 | Visitor enters details → managed in ERP (John) | `POST /public/enquiries` → customer + lead + quote snapshot + UTM; appears instantly in ERP | MVP |
| R9 | On enquiry / package select → PDF for them with the locations they selected, easy to understand (John) | Quote snapshot → `/print/quote/[token]` → Playwright PDF; download on thank-you page + email + WhatsApp | MVP |
| R10 | PDF exact to the reference; only destination & itinerary change; company, T&C, cancellation fixed (call) | `docs/pdf-spec.md` — 16 sections; fixed parts from policy templates set once in ERP | MVP |
| R11 | "Maximum package" per destination; remove/add items; price changes; optional items (call) | `package_option` (default on/off, either/or swap groups) + hotel class + pax → server pricing engine; live price rail | MVP |
| R12 | Activity categories, food, hotel 3★/4★/5★ (call) | `activity.category`, `package_hotel.hotel_class`, `package_price` per class | MVP |
| R13 | Map that highlights the user's selected destinations; whole itinerary shown visually (John) | MapLibre + OpenFreeMap route map: numbered gold markers with nights, animated route, fly-through per day, updates live when options change; same map in PDF | MVP |
| R14 | Research the best map | Done — MapLibre + OpenFreeMap (₹0, no key); Mapbox fallback | — |
| R15 | Online booking possible, payment later (call) | MVP: "Reserve / Request booking" creates a lead at stage *Booking requested*; P2: Razorpay, ₹10k/24h hold | MVP / P2 |
| R16 | Edit the website from the ERP (John) | Website Content module: settings, homepage sections (reorder/hide/edit), banners, testimonials, FAQs, policy pages, packages; publish → on-demand revalidation | MVP |
| R17 | Role-based, scalable, latest tech, new modules later (John) | Role × module × action + scope; modules are DB rows; monorepo with one API for future apps | MVP |
| R18 | Auth flow from S-CUBE / DOJ (John) | DOJ-BE/DOJ-FE pattern, hardened (§6) | MVP |
| R19 | Free hosting now, buy domain at the end; test messages before spending (call) | Vercel (web, ERP) + Render (API) + Neon (Postgres); email/WhatsApp notifications tested on staging; domain last | MVP |
| R20 | Live around 1 Jan; Char Dham season (call) | **Research change:** Char Dham 2027 opens ~9–12 May (not April); dates announced 11 Feb / 6 Mar 2027. Launch "Register interest" on day one, open bookings after 6 Mar | MVP |
| R21 | **Research addition:** 2% TCS on overseas packages from the first rupee (since 1 Apr 2026) | "Book through Apexora — only 2% TCS" explainer on site + TCS line in quotes/PDF (international only); confirm GST with CA | MVP |
| R22 | **Research addition:** Indian conversion levers | Market price struck → you pay → "Save ₹Y"; Veg/Non-veg/Jain meal counts; Hindi-speaking tour manager; WhatsApp-first; reviews/reels; EMI shown only after a lender is signed | MVP / P2 |
| R23 | Agents + files to run the whole app on John's PC (John) | `agents/*` (+ `install-agents.ps1`), `AGENTS.md`, `setup.ps1`, `docker-compose.yml`, `npm run dev` for all three apps | MVP |

## 3. Architecture

```
apexora-holidays/                 (npm workspaces monorepo)
├── apps/
│   ├── web/        Next.js 16 · TypeScript · Tailwind v4 · GSAP + Lenis · MapLibre GL   → public website + /print routes for PDF
│   └── erp/        Next.js 16 · TypeScript · Tailwind v4 + shadcn/ui · TanStack Table · CASL · TanStack Query   → admin ERP
├── services/
│   └── api/        FastAPI · Python 3.12 · SQLAlchemy 2 · Alembic · Pydantic v2 · PostgreSQL · Playwright (PDF)
├── packages/
│   └── shared/     TS types generated from the API's OpenAPI schema · brand tokens · price formatter
├── infra/          docker-compose (Postgres, Mailpit), deploy notes
├── docs/           data model, RBAC, API contract, PDF spec, research summary
├── agents/         backend-api, web-frontend, erp-frontend, qa-reviewer (install-agents.ps1 → .claude/agents)
```

**Why two front-ends and one API:** the public site must be fast, SEO-heavy, animation-rich and statically generated; the ERP is a logged-in data app. Separate apps keep the site bundle small and let the ERP use shadcn/ui on the same Tailwind brand tokens as the site, so both feel like one product. One API means one source of truth and one permission system, and future apps (customer portal, B2B agent portal, mobile app) plug into the same API.

**Data flow**

```
Visitor ─► web (SSG/ISR pages) ──reads──► API /public/*  (published packages, site content)
        └─ customise + enquire ──POST──► API /public/enquiries → Lead + Quote(selection snapshot) + PDF job
ERP user ─► erp ──JWT──► API /v1/*  (RBAC on every route) → edits packages/content → web revalidates (on-demand ISR webhook)
PDF job  ─► Playwright (in API service) opens web /print/quote/{signed-token} → waits for map idle → PDF → storage → link on lead
```

## 4. Stack decisions

| Layer | Choice | Reason |
|---|---|---|
| Public site | Next.js 16 App Router, TS, Tailwind v4, GSAP ScrollTrigger + Lenis, Framer Motion for micro-interactions, View Transitions | Award-style motion, SSG for SEO; WanderOn/Thrillophilia also run Next.js |
| Map | **MapLibre GL JS + OpenFreeMap tiles** (no key, no usage limits) + Turf.js | ₹0; animated route line, numbered gold markers with "3N", fly-to per day; custom midnight/gold style. Mapbox only as fallback |
| ERP UI | Next.js 16 + Tailwind v4 + shadcn/ui (Radix) + TanStack Table + react-hook-form + zod + CASL | Same brand tokens as the website; accessible primitives; we own the component code |
| API | FastAPI + SQLAlchemy 2 + Alembic + Pydantic v2 | Same patterns as DOJ-BE (core/endpoints/models/schemas, dynamic router) |
| DB | **PostgreSQL** (local Docker; prod: **Neon free tier**) | JSONB for flexible itinerary/quote snapshots, full-text search; *(MySQL possible — see open question)* |
| Auth | Argon2 passwords, PyJWT access (15 min) + rotating refresh (7–30 d) with JTI table, refresh in httpOnly cookie | DOJ pattern, hardened (see §6) |
| PDF | Playwright (Chromium) inside API service rendering `web/print/quote/[token]` with CSS paged media | Pixel-perfect, reuses the site components and the live MapLibre map |
| Files | Local disk in dev; Cloudinary free tier in prod | Image resizing/CDN |
| Email | SMTP (Gmail/Zoho) via fastapi-mail; Mailpit locally | Free |
| WhatsApp | MVP: `wa.me` deep links with lead code; Phase 2: Meta WhatsApp Cloud API | Free now |
| Hosting (₹0) | web + erp → Vercel Hobby; API (Docker, Playwright base image) → Render free web service; DB → Neon free (Singapore region) | Render free sleeps after ~15 min idle (first request ~30–60 s) and has 512 MB RAM, so the PDF job runs with one Chromium page at a time and a UptimeRobot ping keeps it warm in business hours; upgrade to Render Starter when traffic grows. Domain bought last (~₹4,300 / 3 yrs as discussed) |

## 5. Data model (summary — full in `docs/data-model.md`)

- **Catalogue:** `region` (International/Domestic) → `destination` (Vietnam, Europe & UK, Char Dham…) → `package` → `package_stop` (ordered city, lat/lng, nights) → `package_day` (title, description, meals B/L/D, stop, images) → `package_hotel` (per stop × class 3★/4★/5★) → `package_inclusion` (per stop or global) / `package_exclusion` → `package_option` (optional activities & upgrades with price, category, default on/off, e.g. "Louvre ↔ Disneyland", "Jungfraujoch") → `package_price` (per hotel class: market price, discount, starting price per adult twin-sharing, child/single supplements, validity, departure dates).
- **Libraries (reuse across packages):** `activity` (category: sightseeing/adventure/food/culture/pilgrimage/shopping), `hotel`, `policy_template` (payment, cancellation, hold, T&C, what-to-expect, visa notes — the fixed PDF parts), `media`.
- **CRM:** `customer` → `lead` (code APX-2027-0001, source, UTM, stage, assignee, follow-up at, lost reason) → `lead_activity` (call/note/WhatsApp/email/stage change) → `quote` (versioned v1, v2…, JSON snapshot of the selection + computed price breakdown + PDF URL + share token + open tracking).
- **Site content (edit the website from the ERP):** `site_setting` (company name, logo, phone, WhatsApp, email, address, GSTIN, social), `page_section` (homepage blocks: hero, destination rail, signature journeys, assurance strip, Char Dham spotlight, testimonials, founder note — ordered, toggleable, JSON props), `banner`, `testimonial`, `faq`, `blog_post` (Phase 2), `seo_meta`.
- **Platform:** `user`, `role`, `module` (portal page), `role_permission` (role × module × actions), `user_role`, `refresh_token`, `audit_log`, `notification`.

## 6. Auth & RBAC (taken from DOJ-BE/DOJ-FE, improved)

Reused from DOJ: `role × portal_page × {view_list, view, create, update, delete, export, email}` matrix, `require_permission(subject, action)` FastAPI dependency, JWT access + refresh with JTI table, compact permission map sent to the client (`{"leads":"l_r_c_u"}`) feeding a CASL ability, `AuthGuard`/`GuestGuard`, axios interceptor with refresh queue.

Fixed / added for Apexora:
1. Blacklisted / rotated refresh tokens are **rejected** (DOJ only logs them), and refresh-token reuse revokes the whole session family.
2. Inactive users are rejected on every request (status check is commented out in DOJ).
3. Refresh token lives in an **httpOnly, Secure, SameSite cookie**, access token in memory — not localStorage.
4. Extra actions: `publish`, `assign`, `approve`; plus **data scope** per role: `own` (sales sees only assigned leads) vs `all`.
5. Login rate limiting (slowapi), password reset by email token, optional 2FA (Phase 2).
6. Every create/update/delete writes `audit_log` (who, what, before/after JSON, IP).
7. Permissions cached per user (in-process TTL; Redis later) instead of a 4-table join per request.

Roles at launch: **Super Admin, Admin/Manager, Sales Executive, Content Editor.** Ready in the matrix for later: Operations, Accounts, B2B Agent, Customer. Full matrix in `docs/rbac.md`.

## 7. Public website (apps/web)

**Pages (MVP):** Home · Destinations index (International / Domestic) · Destination page · Package detail · Customise & enquire · Thank-you (with WhatsApp deep link + PDF download) · Char Dham 2027 landing ("Register interest") · About · Contact · Policies (T&C, privacy, cancellation) · `/print/quote/[token]` (PDF layout, not indexed).

**Home** (from the prototype + research): preloader & logo reveal → video/photo hero → "Where will you go next" pinned destination gallery (8 intl + 7 domestic) → Signature Journeys → Apexora Assurance strip (Indian/Jain meals, Hindi-speaking tour manager, visa assistance, 24×7 WhatsApp, 2% TCS explainer) → Char Dham 2027 spotlight → testimonials/reels → founder note → enquiry CTA → footer. Every block is driven by `page_section` rows so the ERP can reorder/hide/edit them.

**Package detail** (ORN order, open — no signup wall): hero + route string ("3N London · 3N Paris · …") → fact grid (duration, group size, hotel class, meals Veg/Non-veg/Jain, vehicle, tour manager, flights) → highlights → **interactive route map** → day-by-day accordion with B/L/D markers (scrolling a day flies the map to that stop) → where you'll stay (3★/4★/5★ tabs) → inclusions per city / exclusions → what to expect → visa & insurance → payment, cancellation, hold → T&C → FAQs. **Sticky price rail:** market price struck through → "from ₹X per person (twin sharing)" → "Save ₹Y" → hotel class, travellers (adults, children with ages), month/departure date, optional add-ons → live total → **Enquire**, **WhatsApp**, **Download my itinerary (PDF)**.

**Interactive map:** MapLibre + OpenFreeMap with a custom Midnight/Gold style; ordered stops drawn as an animated route line; numbered gold markers labelled with nights; selecting/deselecting optional stops or activities updates the map instantly; "Play journey" button flies through day by day; static SVG fallback on slow devices; same component (animations off) inside the PDF.

**Lead capture:** enquiry form (name, mobile, email, city, travel month/date, adults/children, budget, notes, consent) on package pages and a general "Plan my trip" form; floating WhatsApp button with pre-filled message; one exit-intent offer (Char Dham planner PDF). UTM + referrer captured into the lead. Honeypot + rate limit against spam.

**Quality bar:** Lighthouse ≥ 90 on mobile, LCP < 2.5 s on 4G, images via next/image (AVIF/WebP), JSON-LD (TouristTrip, Product/Offer, FAQPage), sitemap, OG images, reduced-motion support, WCAG AA contrast on gold-on-navy.

## 8. ERP (apps/erp)

| Module | MVP scope |
|---|---|
| Dashboard | New leads today/week, leads by stage & source, overdue follow-ups, top packages, conversion rate |
| Leads / Enquiries | Inbox + Kanban pipeline: New → Contacted → Qualified → Quote Sent → Negotiation → Won / Lost (reason) + On Hold / Future Trip; filters (source, destination, assignee, date, stage); auto round-robin assignment; follow-up date with "My follow-ups today"; activity timeline (notes, calls, WhatsApp, email, stage changes); one-click WhatsApp with lead code; export CSV |
| Quotes | Opens the customer's selection; staff edit hotels/options/prices/dates/pax; save as new version (v2, v3…); regenerate PDF; send via WhatsApp/email; track "PDF opened" |
| Customers | Contact record, all leads/quotes per customer, dedupe by phone/email |
| Packages (CMS) | Create/edit/duplicate/publish packages: stops on a map picker (search city → lat/lng), drag-to-reorder days, meals B/L/D, hotels per class, inclusions per city, optional activities from the library, pricing per class, departure dates, images, SEO; preview on site; draft/published |
| Libraries | Destinations, activities (with categories), hotels, policy templates (payment / cancellation / hold / T&C / what to expect / visa) |
| Website content | Site settings (logo, phone, WhatsApp, email, address, GSTIN, socials), homepage sections (reorder, hide, edit text/images/linked packages), banners/offers, testimonials, FAQs, policy pages; "Publish" triggers site revalidation |
| Media library | Upload, crop, alt text |
| Users & roles | Users, roles, permission matrix editor (DOJ-style grid), data scope |
| Audit log | Filterable history |

Phase 2: bookings & payment schedule (Razorpay), hold product (₹10,000 / 24 h), EMI partner, WhatsApp Cloud API inbox, quotation costing (supplier cost + markup + GST/TCS lines), group departure calendar with seats. Phase 3: supplier/DMC rate sheets, B2B agent portal (Nexus-style), customer login & documents, mobile app.

## 9. Pricing engine (server-side only)

`price = Σ(adults × adult_price[class]) + Σ(children × child_price[class, age band]) + single_supplement × singles + Σ(selected options × per-person price × pax) − removed default options + taxes display (GST, 2% TCS for international)`. The client shows a live estimate using the same rules from `packages/shared`, but the API recomputes and stores the authoritative breakdown in the quote snapshot.

## 10. PDF (full spec in `docs/pdf-spec.md`)

Mirrors the ORN structure, rebranded and written as Apexora's own content: Cover (journey name, nights/days, group size, hotels, vehicle, flights, route string, price block, quote no., validity) → The Journey → Trip Summary → Your Route → Route Map → Highlights → Day by Day (B/L/D) → Where You'll Stay → What's Included (per city) → What's Not Included → What to Expect → Visa & Insurance → (EMI — off until a lender is signed) → Payment & Cancellation + Hold → Terms & Conditions → Contact (advisor name, WhatsApp QR). **Variable parts** come from the package + the customer's selection; **fixed parts** (company intro, T&C, cancellation, payment, contact) come from policy templates set once in the ERP — exactly what Ankita asked for.

## 11. Timeline (11 working days to 1 Jan)

| Day | Backend agent | Web agent | ERP agent |
|---|---|---|---|
| 1 (21 Dec) | Scaffold API, DB, Alembic, auth + RBAC, seed roles & super admin | Scaffold web, design tokens from prototype, layout/header/footer | Scaffold ERP, login, AuthGuard, CASL, layout & menu |
| 2–3 | Catalogue models + CRUD, libraries, media upload, public read endpoints | Home (sections-driven), destinations, destination page | Packages CMS (stops/days/hotels/options/pricing), libraries |
| 4–5 | Pricing engine, enquiries → lead + quote, email, audit log | Package detail + MapLibre route map + price rail | Leads inbox, pipeline, lead detail, follow-ups |
| 6–7 | PDF service (Playwright), quote versions, share tokens, open tracking | `/print/quote/[token]` layout per PDF spec, thank-you page | Quotes editor + PDF regenerate/send, customers |
| 8 | Site content endpoints + revalidation webhook | Wire all sections to CMS, Char Dham landing, SEO/JSON-LD | Website content module, users/roles matrix, audit log |
| 9 | Seed real packages (Vietnam, Europe, Char Dham + 1 per destination) | Motion polish, performance pass | Dashboard |
| 10 | Deploy API to Render (Docker), Neon DB, backups | Deploy web to Vercel | Deploy ERP to Vercel |
| 11 (31 Dec) | QA agent: end-to-end, security, mobile, PDF checks → fixes → **go live 1 Jan** | | |

## 12. What I need from Ankita (via John)

1. Logo files (SVG/PNG, light + dark), final colour hexes if different from the prototype.
2. Company details: legal name, address, phone, WhatsApp number, email, GSTIN (if any), socials.
3. Her own T&C, cancellation and payment policy text (we will not copy ORN's wording).
4. Package data for launch: at least Char Dham, Tungnath, Vietnam, Europe + one per destination — cities, nights, day-by-day, hotels per class, inclusions/exclusions, prices (market & selling), optional activities with prices.
5. Photos she owns or licensed stock choices.
6. Who will use the ERP at launch (names + roles).

## 13. Decisions

Decided 20 Dec 2026: **PostgreSQL**, **shadcn/ui** for the ERP, **Render + Neon** free tiers. MVP = §7 + §8 MVP rows; payments/booking/EMI in Phase 2.

## 14. Build status (updated 20 Dec 2026)

**Done and tested**
- API: all data models + first migration; JWT auth with rotating refresh cookie and reuse detection; role × module × action permissions with own/all scope; audit log; pricing engine (hotel class, child age bands, single rooms, add/remove/either-or options, departure ladder, GST %, 2% TCS on international); enquiry → customer (deduped) + lead (APX code, UTM, round-robin) + frozen quote snapshot; quote versions, share links, open tracking, PDF via Playwright, email + WhatsApp send; packages CMS (save whole package, duplicate, publish rules); destinations, hotels, activities, policy templates & sets; pages & sections, banners, testimonials, FAQs, settings, media upload; dashboard; CSV export. **19 automated tests pass.**
- Website: sections-driven homepage (hero, pinned destination gallery, featured journeys, assurance, Char Dham spotlight, why us, testimonials, enquiry CTA), destinations, destination pages, package page (ORN order, open — no signup wall) with **MapLibre route map** (numbered gold markers, nights, fly-to per day, optional stops, SVG fallback), live price rail, enquiry/PDF modal, thank-you page, shareable online itinerary, Char Dham 2027 page, contact, SEO (metadata, JSON-LD, sitemap, robots), WhatsApp button, Lenis + GSAP motion with reduced-motion support.
- **Itinerary PDF:** 10–12 A4 pages following `docs/pdf-spec.md` (cover with price block, journey, trip summary, route + map, highlights, day by day with B/L/D, hotels, inclusions per city, exclusions, what to expect, visa, payment/cancellation/hold, price breakdown, T&C, contact with WhatsApp QR).
- ERP: login + session refresh, role-filtered menu, dashboard, leads list (search, stage/source/follow-up filters, export), lead detail (pipeline, activity log, follow-ups, assignment, quotes, PDF, copy link, send), quote builder, customers, package editor (9 tabs), destinations, activities, hotels, policies + policy sets, pages & sections editor, testimonials, FAQs, banners, media library, settings (incl. round-robin assignment), users, roles permission matrix, audit log.

**Next (in order)**
1. Ankita's real content: logo files, company/contact details, her T&C and policies, package data and prices (sample prices are placeholders).
2. Package photos for day-by-day and stops (upload in ERP › Media).
3. Deploy (README › Deploying), then QA pass with the `qa-reviewer` agent and Lighthouse on mobile.
4. Phase 2: Razorpay payments + ₹10k/24h hold, WhatsApp Cloud API, Kanban board view, costing (supplier cost + markup), EMI partner, customer login.

## 15. Round 2 — Ankita's review call (21 Dec 2026) + John's asks

Call was in Hindi; requirements below are the translated, de-duplicated asks. Ankita runs the business alone (marketing, leads, pitching, building packages), so **every screen must be usable by one non-technical person in a hurry** — fewer clicks, plain words, nothing she can lose track of. Target: look international-grade before **SATTE, 19–21 Jan 2027, Yashobhoomi, New Delhi**.

| # | Requirement (source) | Built as | Owner |
|---|---|---|---|
| R24 | Upload & serve pictures reliably (John: "like CYD") | Storage adapter `app/core/storage.py`: **Cloudinary** when `CLOUDINARY_*` env is set (same SDK pattern as cyd_Id_BE `utils/cloudinaryConfig.js`), local disk otherwise. Store `secure_url` + `public_id`; delete removes from Cloudinary by stored `public_id` (CYD hard-codes the wrong folder — don't copy that). Folders `apexora/<kind>`; deliver with `f_auto,q_auto`; 10 MB image cap (Cloudinary free plan). Multi-file upload; media list filter by kind/tag/search. Why: Render free disk is wiped on every restart, so local uploads vanish in prod. | backend → erp, web |
| R25 | Website form submitted twice; button never confirmed (John) | Web: synchronous `useRef` lock + spinner + button stays disabled after success until navigation (bug: `finally{setBusy(false)}` re-enabled it mid-navigation; Render cold start makes the wait 30–60 s) + "This can take a few seconds" hint. Idempotency key (`crypto.randomUUID()` per form mount) → API returns the existing lead for a repeated key; server also folds a repeat enquiry (same phone + same package within 10 min) into the first lead as an activity. ERP: same lock on every create/save (the duplicated "Europe test" package came from a double click). | backend, web, erp |
| R26 | Seasonal specials (e.g. Valentine's — Uttarakhand/Himachal) with special pricing (Ankita) | Package `offer_label`, `offer_starts_at`, `offer_ends_at` (special price = the existing market-price-struck → selling-price discount, still computed by the engine). Website: "Special offers" homepage section type `offers` + `/offers` page + badge on cards, auto-hidden when expired. ERP: "Offer" card on the package editor. | backend, web, erp |
| R27 | Separate "Packages" and "Fixed departures (FD)" — ready-made group tours (Ankita) | Uses existing `trip_type=group` + `departure` rows. Website `/fixed-departures`: upcoming dates across packages, seats left, from-price, filter by destination/month. ERP menu item "Fixed departures" (departures calendar/list across packages, edit seats inline). Public API `GET /public/departures`. | backend, web, erp |
| R28 | Customer reviews **with trip photos** — a gallery per trip (Ankita) | Testimonial gets `photos[]`, optional `package_id`/`destination_id`, `travel_month`. Website: reviews show the traveller photo + photo strip, homepage "Traveller moments" gallery with lightbox, package page shows its own reviews. ERP: multi-photo drag-drop uploader. Fix: published testimonial not showing (testimonials section hidden/not revalidated) — ERP warns when the homepage section is hidden. | backend, web, erp |
| R29 | One-page **brochure** per package — ONE image, generate from package OR upload own (spec: `docs/brochure-spec.md`) (like Nexus DMC "Brochure") for calls, WhatsApp, Insta status (Ankita) | Web `/brochure/[slug]` (and `/brochure/quote/[token]`): one page — hero, title, route string, Day 1…N one-liners, top highlights, inclusion icons (flights/hotel/meals/transfers/visa), "from ₹X pp", validity, logo, phone/WhatsApp + QR. Formats: 4:5 post (1080×1350), 9:16 story (1080×1920), A4 one-page PDF (print). PNG/JPG via `modern-screenshot` client-side; static SVG route map (not WebGL). Buttons: package page "Brochure", ERP package list + lead detail "Brochure" + WhatsApp share. | web, erp |
| R30 | Supplier/vendor records in the CRM instead of Excel; which supplier quoted what; two prices — customer vs supplier; B2B/B2C (Ankita) | New module `suppliers`: supplier directory (type DMC/hotel/airline/transport/visa/activity/other, destinations, contact, WhatsApp, email, GSTIN, payment terms, notes, rating). `supplier_quote` per lead: supplier, service, status requested → received → selected/rejected, cost + currency + FX → cost INR paise, valid until, attachment. Quote shows **Your cost / Selling price / Margin** (cost lines visible only with `suppliers.view`). Lead `customer_type` b2c/b2b. CSV export. RBAC module + seed + audit. | backend, erp |
| R31 | "Ma'am share the Bali package" — don't forget while 3–4 other calls come in (Ankita) | `task` (reminder): title, due_at, optional lead, done. Quick-add from anywhere in the ERP (header button + `N` shortcut), natural presets (In 1 hour / This evening / Tomorrow 10am), "Today" list on dashboard, overdue count badge in header. | backend, erp |
| R32 | Build a custom package for a lead from inside the ERP, not via the website (Ankita) | Lead detail → "Custom trip": duplicate any package as a **private** copy (`visibility=private`: never listed on the website, usable in quotes/PDF/brochure by token) or start blank → opens package editor → quote. | backend, erp |
| R33 | Professional enough for SATTE; company details everywhere (Ankita) | Dashboard "Ready for launch" checklist: logo, legal name, phone, WhatsApp, address, email, socials, ≥3 testimonials with photos, policies filled, ≥2 published packages per featured destination. Each item links to the screen that fixes it. | erp |
| R34 | Price font looked unprofessional (Ankita) | Done in af59d46 — QA verifies on cards, rail, PDF. | qa |
| R35 | Easiest possible UI (John) | `ux-reviewer` agent pass over ERP + web flows above; plain labels, empty states that say what to do next, no dead ends. | ux-reviewer |

**Order:** backend-api (R24–R28, R30–R32 models → endpoints → OpenAPI → tests) ∥ web-frontend (R25 client, R29 brochure — no API change needed) → `npm run gen:types` → erp-frontend ∥ web-frontend (R26–R28) → qa-reviewer ∥ ux-reviewer.

**Needs from John:** a new Cloudinary account — put `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `services/api/.env` and on Render. Never commit them.
