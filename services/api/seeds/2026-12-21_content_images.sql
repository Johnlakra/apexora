-- 1 home hero
UPDATE page_section SET props = jsonb_set(props, '{image_url}', '"/img/hero-backdrop-1193.webp"'), updated_at = now() WHERE type = 'hero' AND page_id = (SELECT id FROM page WHERE slug = 'home');
-- 2 home spotlight (Char Dham)
UPDATE page_section SET props = jsonb_set(props, '{image_url}', '"/img/band-chardham-1345.webp"'), updated_at = now() WHERE type = 'spotlight' AND page_id = (SELECT id FROM page WHERE slug = 'home');
-- 3 home "why us" photos, matched by title
UPDATE page_section SET props = jsonb_set(props, '{items}', (SELECT jsonb_agg(CASE it->>'title' WHEN 'Destination specialists' THEN jsonb_set(it, '{image_url}', '"/img/why-specialist-900.webp"') WHEN 'Tailored, not templated' THEN jsonb_set(it, '{image_url}', '"/img/why-tailor-900.webp"') WHEN 'Support that answers' THEN jsonb_set(it, '{image_url}', '"/img/why-support-900.webp"') ELSE it END ORDER BY ord) FROM jsonb_array_elements(props->'items') WITH ORDINALITY AS t(it, ord))), updated_at = now() WHERE type = 'why_us' AND page_id = (SELECT id FROM page WHERE slug = 'home');
-- 4 home closing CTA
UPDATE page_section SET props = jsonb_set(props, '{image_url}', '"/img/cta-night-1193.webp"'), updated_at = now() WHERE type = 'cta' AND page_id = (SELECT id FROM page WHERE slug = 'home');
-- 5 package covers and banners
UPDATE package SET hero_url = '/img/band-europe-1341.webp', card_url = '/img/pkg-europe-700.webp', updated_at = now() WHERE slug = 'grand-europe-15n';
UPDATE package SET hero_url = '/img/band-vietnam-1273.webp', card_url = '/img/pkg-vietnam-700.webp', updated_at = now() WHERE slug = 'vietnam-grand-discovery-9n';
UPDATE package SET hero_url = '/img/band-chardham-1345.webp', card_url = '/img/pkg-chardham-700.webp', updated_at = now() WHERE slug = 'char-dham-yatra-9n';
UPDATE package SET hero_url = '/img/day-kedarnath-900.webp', card_url = '/img/day-kedarnath-600.webp', updated_at = now() WHERE slug = 'tungnath-chopta-4n';
-- 6 day photos
UPDATE package_day d SET image_url = v.url FROM (VALUES
 ('vietnam-grand-discovery-9n',1,'/img/day-hanoi-900.webp'),('vietnam-grand-discovery-9n',2,'/img/day-halong-900.webp'),('vietnam-grand-discovery-9n',5,'/img/day-hoian-900.webp'),('vietnam-grand-discovery-9n',8,'/img/day-phuquoc-900.webp'),('vietnam-grand-discovery-9n',10,'/img/day-saigon-900.webp'),
 ('grand-europe-15n',5,'/img/dest-europe-1000.webp'),('grand-europe-15n',10,'/img/band-europe-900.webp'),('grand-europe-15n',13,'/img/day-venice-900.webp'),
 ('char-dham-yatra-9n',1,'/img/day-haridwar-900.webp'),('char-dham-yatra-9n',3,'/img/day-yamunotri-900.webp'),('char-dham-yatra-9n',5,'/img/day-gangotri-900.webp'),('char-dham-yatra-9n',7,'/img/day-kedarnath-900.webp'),('char-dham-yatra-9n',8,'/img/day-badrinath-842.webp'),('char-dham-yatra-9n',9,'/img/day-mana-900.webp'),
 ('tungnath-chopta-4n',3,'/img/day-kedarnath-900.webp')
) AS v(slug, day, url), package p WHERE p.slug = v.slug AND d.package_id = p.id AND d.day_number = v.day;
-- 7 route stop photos (PDF route cards)
UPDATE package_stop s SET image_url = v.url FROM (VALUES
 ('vietnam-grand-discovery-9n',1,'/img/day-hanoi-600.webp'),('vietnam-grand-discovery-9n',2,'/img/day-halong-600.webp'),('vietnam-grand-discovery-9n',3,'/img/day-hoian-600.webp'),('vietnam-grand-discovery-9n',4,'/img/day-phuquoc-600.webp'),('vietnam-grand-discovery-9n',5,'/img/day-saigon-600.webp'),
 ('char-dham-yatra-9n',1,'/img/day-haridwar-600.webp'),('char-dham-yatra-9n',2,'/img/day-yamunotri-600.webp'),('char-dham-yatra-9n',3,'/img/day-gangotri-600.webp'),('char-dham-yatra-9n',4,'/img/day-kedarnath-600.webp'),('char-dham-yatra-9n',5,'/img/day-badrinath-600.webp'),('char-dham-yatra-9n',6,'/img/band-chardham-900.webp')
) AS v(slug, ord, url), package p WHERE p.slug = v.slug AND s.package_id = p.id AND s."order" = v.ord;
-- 8 home hero wording from the prototype (globe + search are on by default; set show_globe / show_search to false to hide)
UPDATE page_section SET props = props || '{"eyebrow": "Custom holidays, crafted for you", "title": "Aspire to create memorable experiences.", "subtitle": "Tailor-made journeys across Europe, Southeast Asia, Dubai and the best of India, planned end to end by specialists who know every stop.", "primary_cta": {"label": "Plan my holiday", "href": "/plan-my-trip"}, "secondary_cta": {"label": "Explore destinations", "href": "/destinations"}, "show_globe": true, "show_search": true}'::jsonb, updated_at = now() WHERE type = 'hero' AND page_id = (SELECT id FROM page WHERE slug = 'home');
