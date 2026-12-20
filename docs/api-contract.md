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
