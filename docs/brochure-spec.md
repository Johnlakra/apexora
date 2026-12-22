# Brochure spec (R29) — one image per package

A brochure is **one image** (not a multi-page PDF) that Ankita sends on WhatsApp during a call, posts as an Instagram status/post, or prints. The full itinerary PDF stays the detailed version. It must look as polished as our PDF, in Apexora's brand (AGENTS.md tokens + fonts) — never Nexus's colours, logo or wording.

Reference studied: Nexus DMC brochures (Thailand, New Zealand, Europe, Singapore–Malaysia; kept outside the repo). We copy the **information order and density**, not the design or text.

## Two ways to get a brochure (per package)
1. **Generate** from the package (default) — rendered by the website at `/brochure/[slug]` (and `/brochure/quote/[token]` for a customer's own quote), downloadable as PNG/JPG, or one-page PDF.
2. **Upload my own** — Ankita uploads a designed image (Canva etc.) in the ERP package editor → `package.brochure_url`. When `brochure_mode = "uploaded"` and an image exists, every "Brochure" button (website package page, ERP, WhatsApp share) serves the uploaded image instead of the generated one. She can switch back to generated anytime.

## Layout (top → bottom), 1080 × 1350 (4:5 post) default; also 1080 × 1920 story and A4
1. **Top bar** — Apexora logo (left), phone + email (right). Ivory or night background.
2. **Hero** (~45% height) — package hero photo, full bleed, dark gradient for legibility.
   - Optional script tagline above the title (`brochure_tagline`, e.g. "Discover", "Chalo", "Magical") in an italic display face, gold.
   - **Destination title** very large (Cormorant Garamond 600 or a heavy condensed display weight; must fit on 1–2 lines — auto-shrink to fit).
   - "N NIGHTS | N DAYS" under the title.
   - Corner badge when `flights_included`: "with Flights" (gold circle/ribbon). Offer badge when an offer is active (R26), e.g. "Valentine's Special".
3. **Price band** (navy) — "Starting from" · **₹X,XX,XXX\*** · "per person" (readable sans font from af59d46, Indian grouping) | right side: "N NIGHTS | N DAYS" + route string "Pattaya 3N · Bangkok 1N". Struck market price + "Save ₹Y" when discounted.
4. **Body — two columns**
   - Left card: **Departure dates** (from upcoming `departure` rows, "19 May – 23 May 2027", max ~10, two columns if many; hide card if none → highlights take full width). Below it the **inclusion icon row**.
   - Right: **Highlights** (section tag label, up to 6–8 bullets from `highlights`) then **Day-wise itinerary** ("Day 1: Arrival in Bangkok, transfer to Pattaya" — day titles only). Long trips: compress (smaller type / two columns / merge "Day 6–8: Leisure in Bali") — never overflow, never a second page.
5. **Inclusion icons** — from `brochure_inclusions` (flights, hotels, transfers, sightseeing, meals, visa, insurance, tour_manager); icon + label, gold line icons on navy/ivory.
6. **Departure cities strip** (gold band) — `departure_cities` ("DEPARTURE CITIES ✈ DELHI ✈ MUMBAI …"); hidden if empty.
7. **Footer** (night) — website URL, phone, WhatsApp QR (small), "*T&C apply" vertical micro-text.

Rules: one image, nothing cut off at any of the three sizes; all text from package data (content is data); images loaded crossOrigin anonymous so export works; static layout (no MapLibre); passes WCAG AA contrast for text over photos (use gradient scrims).

## New package fields (backend)
`brochure_mode` ("generated" | "uploaded", default generated), `brochure_url` (uploaded image), `brochure_tagline` (≤40 chars), `departure_cities` (list of strings), `brochure_inclusions` (list of keys above). Public package output includes them.
