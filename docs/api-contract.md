# API Contract (v1 draft)

Base: `/v1` (authenticated, JWT bearer) and `/public` (no auth). OpenAPI at `/docs`; TS types generated into `packages/shared` with `openapi-typescript`. Errors: `{ "detail": "...", "code": "LEAD_NOT_FOUND" }`. Lists: `?page=&page_size=&sort=&q=` → `{ items, total, page, page_size }`.

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/v1/auth/login` | email + password → access token (body) + refresh cookie + `{ user, permissions, scopes }` |
| POST | `/v1/auth/refresh` | cookie → new access + rotated cookie |
| POST | `/v1/auth/logout` | revokes family |
| GET | `/v1/auth/me` | user + permission map |
| POST | `/v1/auth/forgot-password`, `/v1/auth/reset-password` | email token |

## Public (website)
| Method | Path | Notes |
|---|---|---|
| GET | `/public/site` | settings + navigation + footer |
| GET | `/public/pages/{slug}` | page + visible sections (resolved, e.g. linked packages expanded) |
| GET | `/public/destinations` / `/public/destinations/{slug}` | published only |
| GET | `/public/packages?destination=&region=&nights=&budget=&month=&theme=` | cards |
| GET | `/public/packages/{slug}` | full detail incl. stops, days, hotels, options, prices, policies |
| POST | `/public/price-quote` | selection → authoritative price breakdown (no lead created) |
| POST | `/public/enquiries` | contact + selection → creates customer/lead/quote, queues PDF, returns `{ lead_code, quote_token, whatsapp_url }`; honeypot + rate limit |
| GET | `/public/quotes/{token}` | data for `/print` and the thank-you page; records open |
| GET | `/public/quotes/{token}/pdf` | redirects to stored PDF (generates if missing) |

## ERP (all guarded by `require(module, action)`)
- `/v1/dashboard/summary`
- `/v1/leads` CRUD · `/v1/leads/{id}/stage` · `/v1/leads/{id}/assign` · `/v1/leads/{id}/activities` · `/v1/leads/export`
- `/v1/quotes` · `/v1/quotes/{id}/versions` · `/v1/quotes/{id}/pdf` (regenerate) · `/v1/quotes/{id}/send` (email; returns WhatsApp link)
- `/v1/customers` CRUD
- `/v1/packages` CRUD · `/v1/packages/{id}/duplicate` · `/v1/packages/{id}/publish` · nested `/stops`, `/days`, `/hotels`, `/inclusions`, `/exclusions`, `/options`, `/prices`, `/departures`, `/media` (bulk save endpoints for the editor)
- `/v1/destinations`, `/v1/activities`, `/v1/hotels`, `/v1/policy-templates`, `/v1/policy-sets`
- `/v1/site/settings`, `/v1/site/pages`, `/v1/site/pages/{id}/sections` (reorder/toggle/edit), `/v1/banners`, `/v1/testimonials`, `/v1/faqs`, `/v1/site/publish` (calls web revalidation webhook)
- `/v1/media` (multipart upload)
- `/v1/users`, `/v1/roles`, `/v1/roles/{id}/permissions`, `/v1/modules`
- `/v1/audit-logs`

## Web revalidation
API calls `POST {WEB_URL}/api/revalidate` with `x-revalidate-secret` and `{ tags: ["package:<slug>", "home"] }` after publish.

## Round 2 additions (PLAN.md section 15, R24–R32)

### Idempotency (R25)
Create endpoints accept an optional `Idempotency-Key` header (≤100 chars; `crypto.randomUUID()` per form mount). Repeating a key within 24 h returns the first result (same status) and creates nothing. Covered: `POST /public/enquiries` (also accepts `client_ref` in the body), every generic library create (`/v1/destinations`, `/v1/hotels`, `/v1/activities`, `/v1/policy-templates`, `/v1/banners`, `/v1/testimonials`, `/v1/faqs`, `/v1/suppliers`), `POST /v1/leads`, `POST /v1/leads/{id}/quotes` (a repeat returns the first quote incl. its `share_token`, kept 24 h), `POST /v1/packages`, `POST /v1/packages/{id}/duplicate`, `POST /v1/tasks`, `POST /v1/leads/{id}/supplier-quotes`, `POST /v1/leads/{id}/custom-package`. A request still running with the same key → 409.
Enquiries also fold repeats: same normalised phone + same package (or both none) within 10 min → the first lead's response (same `lead_code`, `quote_token`) plus a "Repeat enquiry" note on that lead.

### Public
| Method | Path | Notes |
|---|---|---|
| GET | `/public/packages?offer=true&trip_type=group` | new filters; cards add `offer_label`, `offer_starts_at`, `offer_ends_at`, `offer_active`, `visibility`, `brochure_mode`, `brochure_image`, `brochure_tagline`, `departure_cities`, `brochure_inclusions` |
| GET | `/public/packages/{slug}` | adds `offer_active`, brochure fields (`brochure_image` = uploaded brochure URL when `brochure_mode=uploaded`, else null; raw `brochure_url` not exposed), `testimonials[]` (this package's published reviews), departures limited to upcoming + not closed with `seats_left` and computed `status` (`seats_booked` removed) |
| GET | `/public/packages/preview/{token}` | staff draft preview (HANDOFF #4): same payload as `/public/packages/{slug}` but drafts and private trips are included. `token` comes from `GET /v1/packages/{id}/preview-token` and expires after 30 min. Invalid, expired or tampered token → 404 (never 401). Responses send `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`. Web `/brochure/{slug}?generated=1&preview=<token>` should fetch this instead of the slug endpoint |
| GET | `/public/departures?destination=&month=YYYY-MM&trip_type=&limit=` | `[{ id, start_date, end_date, seats_total, seats_left, status, price_delta_paise, from_price_paise, market_price_paise, package: PackageCard }]`, soonest first |
| GET | `/public/testimonials?package=&destination=&with_photos=&page=&page_size=` | `{ items: PublicTestimonial[], total, page, page_size }`; item: `{ id, name, city, trip, quote, rating, image_url, video_url, photos[], travel_month, package_slug, package_title, destination_slug, destination_name }` (Cloudinary images already `f_auto,q_auto`) |
| GET | `/public/pages/{slug}` | section `testimonials` items now PublicTestimonial; new section types `offers` (`props.packages` = cards, `props.limit`) and `traveller_moments` (`props.photos = [{ url, name, trip, travel_month, package_slug, testimonial_id }]`) |
Private packages (`visibility=private`) never appear in any public list, section, slug lookup or price-quote; quotes and `/public/quotes/{token}` still work for them.

### ERP
| Method | Path | Permission | Notes |
|---|---|---|---|
| POST | `/v1/media` | media:create | multipart `file`; query `alt`, `tag`. → MediaOut `{ id, url, delivery_url, width, height, mime, kind, tag, alt, size_bytes, provider, original_name, created_at }`. Images ≤10 MB; PDF/MP4 ≤20 MB local (PDF 10 MB on Cloudinary) |
| POST | `/v1/media/batch` | media:create | multipart repeated `files` (≤20); query `tag` → `{ items: MediaOut[], errors: [{ filename, detail, status_code }] }` (partial success) |
| GET | `/v1/media?kind=&tag=&q=&page=&page_size=` | media:list | Page[MediaOut] |
| GET | `/v1/media/tags` | media:list | tags in use |
| DELETE | `/v1/media/{id}` | media:delete | also deletes the stored file (Cloudinary by `public_id`) |
| GET | `/v1/site/health` | site_content:list | SiteHealth `{ homepage: { exists, is_published, page_id, sections: { testimonials, traveller_moments, offers: "visible"|"hidden"|"missing" } }, testimonials: { published, with_photos }, storage: { provider, persistent }, revalidation: { at, ok, status, error, tags }, warnings: [{ code, message }] }` |
| GET | `/v1/departures?package_id=&destination_id=&date_from=&date_to=&include_past=` | packages:list | Page[DepartureRow] `{ id, package_id, package_title, package_slug, package_status, trip_type, destination_name, start_date, end_date, seats_total, seats_booked, seats_left, price_delta_paise, status, from_price_paise }` |
| PATCH | `/v1/departures/{id}` | packages:update | `{ start_date?, seats_total?, seats_booked?, price_delta_paise?, status? }` → DepartureRow |
| GET | `/v1/packages/options?status=&visibility=&destination_id=` | packages:list | `[{ id, title, slug, nights, status, visibility, destination_id }]`, up to 2000, sorted by title — dropdowns + launch checklist |
| GET | `/v1/packages/{id}/preview-token` | packages:view | → PreviewTokenOut `{ token, expires_at, slug }`; token = HS256 JWT `{ pkg, type: "pkg_preview", aud: "apexora:pkg_preview", exp: +30 min }`. Not usable as a Bearer token (401), and access tokens are not accepted as preview tokens (404). Not audited (reads are not) |
| POST | `/v1/quotes/preview` | quotes:create, quotes:view or leads:view | body = Selection (`package_id`, works for draft/private packages) → same breakdown as `/public/price-quote`; saves nothing |
| GET/POST | `/v1/packages` | packages | list adds `?visibility=public|private&offer=true`; PackageIn adds offer + visibility + brochure fields. Offer datetimes: send ISO with offset (e.g. `2027-02-14T23:59:59+05:30`); values without an offset are taken as India time; `offer_active` compares absolute instants. Departure ids are now stable across package saves (upsert by id) |
| POST | `/v1/leads/{id}/custom-package` | packages:create (+ lead in scope) | `{ from_package_id? }` → `{ package_id, slug, title, visibility: "private" }`; copy (or blank) as private `fit` draft titled "<Customer> — <Package>" |
| CRUD | `/v1/suppliers` (+ `GET /v1/suppliers/export` CSV) | suppliers | SupplierIn `{ name, type, destinations[], contact_name, phone, whatsapp, email, gstin, payment_terms, notes, rating, is_active }`; list `?q=&destination=&type=&is_active=&page=&page_size=` — `q` also searches phone and destinations; `destination` = case-insensitive exact match on one array element |
| GET/POST | `/v1/leads/{id}/supplier-quotes` | suppliers:list / create | SupplierQuoteIn `{ supplier_id, service, status, currency, amount_minor, fx_rate, valid_until, notes, attachment_url, requested_at, received_at }` → SupplierQuoteOut (+ `cost_inr_paise`, `supplier`) |
| PATCH/DELETE | `/v1/supplier-quotes/{id}` | suppliers:update / delete | |
| POST | `/v1/supplier-quotes/{id}/select` | suppliers:update | marks selected, others for same lead+service rejected; returns all supplier quotes of the lead |
| PUT | `/v1/quotes/{id}/cost` | suppliers:update | `{ cost_paise: int|null }` → `{ quote_id, cost_paise, margin_paise, cost_source, selling_paise }` |
| GET | `/v1/leads/{id}/quotes`, `/v1/quotes/{id}`, POST `/v1/leads/{id}/quotes` | quotes | add `cost_paise`, `margin_paise` (= pre-tax subtotal − cost), `cost_source`, `selling_paise` **only** with suppliers:view |
| GET | `/v1/tasks?when=today|overdue|upcoming|done&lead_id=&assigned_to=` | tasks:list (scope own/all) | Page[TaskOut] `{ id, title, notes, due_at, lead_id, lead_code, customer_name, assigned_to, assignee, done_at, is_done, is_overdue, created_by, created_at }` |
| GET | `/v1/tasks/summary` | tasks:list | `{ today, overdue, upcoming, attention }`; `attention` = open tasks due before the end of today (overdue + due later today, each once) — use it for the header badge |
| POST / PATCH / DELETE | `/v1/tasks`, `/v1/tasks/{id}` | tasks | TaskIn `{ title, due_at, notes?, lead_id?, assigned_to? }` (assignee needs tasks:assign); PATCH `{ done: true|false, ... }` |
| GET | `/v1/dashboard/summary` | dashboard:view | adds `tasks_today`, `tasks_overdue` (null without tasks:list) |
Leads: `customer_type` (`b2c`|`b2b`, default b2c) on LeadOut, LeadCreate, LeadUpdate. Testimonials (ERP): TestimonialIn adds `photos[]`, `package_id`, `destination_id`, `travel_month`; TestimonialOut adds `package_title`, `package_slug`, `destination_name`; list `?filter=package_id&filter_value=`.

### Web revalidation tags sent by the API (round 2)
Testimonial writes: `home, page:home, pages, site, packages, testimonials`. Package save/publish: `packages, package:<slug>, home, page:home, pages, destinations, departures, offers`. Departure PATCH: `packages, departures, package:<slug>`. Failed revalidations (incl. HTTP 401 for a wrong secret) are now logged and shown in `/v1/site/health`.

### QA hardening (round 2)
- **Enquiry folding:** a repeat without the original `Idempotency-Key` returns only `{ lead_code, whatsapp_url }` (`quote_token` and `pdf_url` are null), unless the selection changed for the same package: then a new quote version is created on the first lead and its token is returned. Without a package, repeats fold only for the same destination. Keys starting with `lead:`, `internal:` or `system:` are ignored (treated as no key).
- **Media:** SVG is no longer accepted. Allowed: JPG, PNG, WebP, AVIF, PDF, MP4. The type is detected from the file bytes; the browser's content type is ignored (415 otherwise). Request caps: `/v1/media` 25 MB, `/v1/media/batch` 60 MB in total; `Content-Length` is required (411). In production without Cloudinary keys, uploads return 503 "Image storage not configured". Local `/media/*` files are served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`.
- **URLs:** image, photo, video, brochure and attachment URL fields accept only `https://`/`http://` links or site-relative paths (`/img/...`); anything else returns 422.
- **Departures in `PUT /v1/packages/{id}`:** `seats_booked` is ignored for existing departure ids (bookings change only via `PATCH /v1/departures/{id}`); 422 when `seats_booked > seats_total` or values are negative. Duplicated packages start with 0 booked seats.
- **Custom trip:** `POST /v1/leads/{id}/custom-package` sets the lead's `package_id` to the new private package. Without packages:create it returns 403 "Ask an admin to create custom trips".
- **Reminders drive follow-ups:** `lead.next_follow_up_at` is kept equal to the earliest open task for that lead (null when there is none) on every task create, update, done and delete.
- **CSV exports** (leads, suppliers) prefix cells starting with `= + - @` (including phone numbers like `+91…`) with `'`.
- **Retention:** idempotency records, including the plain-text quote share token in replayable enquiry and quote responses, are kept 24 h, then purged at startup, hourly and on each new claim.
