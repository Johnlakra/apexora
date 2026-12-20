# Data Model (PostgreSQL)

Conventions: `snake_case` tables, `id BIGINT identity` PK, `uuid` public ids where exposed to visitors, `created_at/updated_at/created_by/updated_by` on every table, soft delete via `deleted_at`, money in **INR paise as BIGINT** (never float), JSONB only for genuinely free-form blobs (section props, quote snapshot).

## Platform / auth

| Table | Key columns |
|---|---|
| `app_user` | name, email (unique), phone, password_hash (argon2), status (active/disabled), last_login_at, avatar_media_id |
| `role` | name (unique), description, is_system |
| `module` | key (`leads`, `packages`…), name, group (CRM / Catalogue / Website / Admin), sort_order |
| `role_permission` | role_id, module_id, can_list, can_view, can_create, can_update, can_delete, can_export, can_publish, can_assign, scope (`own` / `all`) — unique(role_id, module_id) |
| `user_role` | user_id, role_id (many-to-many; permissions are the union) |
| `refresh_token` | user_id, jti (unique), family_id, expires_at, revoked_at, replaced_by_jti, user_agent, ip |
| `password_reset` | user_id, token_hash, expires_at, used_at |
| `audit_log` | actor_user_id, module, entity, entity_id, action, before JSONB, after JSONB, ip, at |
| `notification` | user_id, type, title, body, link, read_at |

## Catalogue

| Table | Key columns |
|---|---|
| `region` | key (`international` / `domestic`), name |
| `destination` | region_id, name, slug, country, hero_media_id, summary, best_months (int[]), lat, lng, default_zoom, sort_order, is_published, seo_title, seo_description |
| `package` | uuid, destination_id, title, slug, subtitle, journey_intro (The Journey), nights, days, trip_type (group / private / fit), max_group_size, vehicle, flights_included, flights_note ("into London out of Rome"), tour_manager, meals_summary, diet_options (veg/nonveg/jain), visa_note, highlights (text[]), food_highlights (text[]), what_to_expect_template_id, policy_set_id, status (draft / published / archived), is_featured, sort_order, hero_media_id, seo_* |
| `package_stop` | package_id, order, city, country, lat, lng, nights, is_optional, note |
| `package_day` | package_id, day_number, stop_id, title, description (rich text), meals_b, meals_l, meals_d, meal_note ("Packed dinner"), image_media_id |
| `hotel` | name, city, country, star_class, address, lat, lng, media_ids |
| `package_hotel` | package_id, stop_id, hotel_class (3/4/5), hotel_id, room_type, board ("Breakfast"), or_similar bool |
| `package_inclusion` | package_id, stop_id NULL (= whole trip), text, sort_order |
| `package_exclusion` | package_id, text, sort_order |
| `activity` | name, category (sightseeing / adventure / food / culture / pilgrimage / shopping / transfer / upgrade), city, description, default_price_paise, media_id |
| `package_option` | package_id, activity_id NULL, day_id NULL, label, description, price_per_adult_paise, price_per_child_paise, default_selected, group_key (for "either/or" swaps e.g. Louvre ↔ Disneyland), sort_order |
| `package_price` | package_id, hotel_class, market_price_paise, discount_paise, selling_price_paise (per adult, twin sharing), child_with_bed_paise, child_without_bed_paise, infant_paise, single_supplement_paise, valid_from, valid_to |
| `departure` | package_id, start_date, seats_total, seats_booked, price_delta_paise (per person, airline-style ladder), status (open / few_left / sold_out / closed) |
| `policy_template` | kind (payment / cancellation / hold / terms / what_to_expect / visa / contact / company_intro), name, body (rich text or structured JSON rows for tables) |
| `policy_set` | name ("International group default", "Domestic default", "Char Dham") + link table `policy_set_item(policy_set_id, policy_template_id, sort_order)` |
| `media` | url, storage_key, mime, width, height, alt, credit, uploaded_by |
| `package_media` | package_id, media_id, sort_order, caption |

## CRM

| Table | Key columns |
|---|---|
| `customer` | name, phone (E.164, indexed), email, city, notes; dedupe on phone/email |
| `lead` | code (`APX-2027-0001`), customer_id, package_id NULL, destination_id NULL, source (website_form / package_pdf / whatsapp / instagram / referral / walk_in / phone / ads), utm_source/medium/campaign, referrer_url, travel_month, travel_date, adults, children, child_ages int[], budget_band, message, stage, lost_reason, assigned_to, next_follow_up_at, consent_at |
| `lead_activity` | lead_id, type (note / call / whatsapp / email / stage_change / assignment / quote_sent / pdf_opened), body, meta JSONB, by_user_id, at |
| `quote` | uuid, lead_id, package_id, version, status (draft / sent / accepted / expired), snapshot JSONB (full resolved itinerary: stops, days, hotels, selected options, policies), price_breakdown JSONB, total_paise, valid_until, pdf_media_id, share_token_hash, first_opened_at, open_count, created_by |

## Website content

| Table | Key columns |
|---|---|
| `site_setting` | key, value JSONB (company, contact, social, analytics ids, whatsapp default text) |
| `page` | slug (`home`, `about`, `char-dham-2027`…), title, seo_* |
| `page_section` | page_id, type (hero / destination_rail / signature_journeys / assurance / spotlight / testimonials / founder_note / cta / rich_text / faq), props JSONB (validated per type by Pydantic), sort_order, is_visible |
| `banner` | title, subtitle, media_id, link, starts_at, ends_at, is_active |
| `testimonial` | name, city, trip, quote, rating, media_id / video_url, is_published |
| `faq` | scope (global / destination / package), ref_id, question, answer, sort_order |

## Key indexes
`lead(stage, assigned_to)`, `lead(next_follow_up_at)`, `lead(created_at)`, `customer(phone)`, `package(destination_id, status)`, `package(slug)` unique, `destination(slug)` unique, GIN full-text on `package(title, subtitle)`.
