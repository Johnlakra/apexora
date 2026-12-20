# Research Summary (Dec 2026)

Condensed from the competitive teardown run for this project. Treat figures as of December 2026; re-check free-tier limits before launch.

## Competitors
- **ORN.com + Nexus DMC are one company** (ORN Ventures / TripFactory; shared CDN and URL patterns). ORN = premium B2C showcase, Nexus = B2B storefront for agents.
- **ORN — borrow:** market price vs "you pay" with save badge; route string "3N Paris · 1N Amsterdam…"; fact grid (duration, group size, hotel class, meals with Veg/Non-veg/Jain counts, vehicle, tour manager, flights); optional add-on chips; sticky price box; ₹10,000 / 24-hour hold adjusted against first instalment; airline-style fares that rise as seats fill; "on the ground" proof section; agents can save a selection as a quote. **Avoid:** the signup wall before the itinerary, and their internally inconsistent cancellation tables.
- **Nexus — borrow (later):** admin vs staff logins, quote builder with quote-open tracking, built-in CRM, shareable flyers, manual partner activation, white-label agent websites.
- **Thomas Cook:** a named guarantee bundle (TC C.A.R.E. / TravelSure with visa-rejection cover) and early-bird scarcity offers → Apexora Assurance.
- **WanderOn:** Next.js, mega-menu by intent (international / India / group / weekend / festivals), strike-through + "onwards" pricing, departure calendar, staged payments instead of EMI.
- **Thrillophilia:** "Request Callback" on every card, hooks in titles ("FREE Visa", "with Flights"), ratings on cards, SEO-heavy mega-menu.
- **Apextion DMC:** a Europe/UK/Scandinavia ground-handling supplier (static brochure site) — a supplier for Apexora, not a design reference.

## Market facts
- TCS on overseas tour packages: flat **2% from the first rupee** since 1 April 2026 (self-booked LRS remittances: nil to ₹10 lakh, 20% above). Domestic packages: no TCS. GST treatment to confirm with a CA.
- **Char Dham 2027:** Akshaya Tritiya 9 May 2027 → Yamunotri/Gangotri ~9 May, Kedarnath ~10–11 May, Badrinath ~12 May; official dates announced 11 Feb (Badrinath) and 6 Mar (Kedarnath); free mandatory registration at registrationandtouristcare.uk.gov.in.
- Indicative per-person bands seen: Bali ₹27.8k–₹92.8k, Thailand ₹24.6k–₹64k, Dubai + Abu Dhabi ₹41.4k–₹75k, Vietnam from ₹34k (groups ₹73k–₹1.03L), Europe 7–8 days ~₹2.2L with flights.
- Norms: small hold → deposit → balance 21–45 days before departure; stepped cancellation (10% → 25–50% → 100% inside ~15 days); visa fees always non-refundable.

## Technology
- **Map:** MapLibre GL JS + OpenFreeMap (no key, no limits, attribution required). Mapbox free to 50k loads/month as fallback. Google Maps not recommended for a custom luxury style.
- **PDF:** headless Chromium (Playwright) rendering a print route; only a browser engine renders web fonts, CSS grid and the WebGL map faithfully. @react-pdf / WeasyPrint need the map pre-rendered as an image.
- **Hosting:** Vercel Hobby for the Next.js apps (check commercial-use terms; upgrade path Pro/Cloudflare); always-on VM for API + Chromium.
- **Awwwards references:** Travel Next Level (SOTD Dec 2024), Travel Sensations, Snami Travel, Spain Collection Travel, Lithuania Travel. Juries weigh Design 40%, Usability 30%, Creativity 20%, Content 10% — speed and usability matter almost as much as looks.

## Sources
- ORN how it works — https://www.orn.com/tours/how-it-works
- ORN Wonders of Europe — https://www.orn.com/tours/wonders-of-europe-8660541
- Nexus DMC — https://www.nexusdmc.com/ · agents — https://www.nexusdmc.com/cp/agents-2071
- ORN Ventures funding — https://news.webindia123.com/news/Articles/Business/20241030/4250947.html
- Thomas Cook Europe 2027 — https://travelbizmonitor.com/top-stories/thomas-cook-india-unveils-europe-summer-2027-with-offers-for-first-1000-customers/
- WanderOn Vietnam — https://wanderon.in/international-trips/vietnam-tour-packages
- Thrillophilia Bali — https://www.thrillophilia.com/states/bali-state/tours
- Apextion — https://apextiondmc.com/about/
- TCS 2026 — https://tripcabinet.com/blog/tcs-on-foreign-travel-tour-packages-2026
- Char Dham registration — https://www.namasteindiatrip.com/travel-guide/chardham-yatra-registration
- OpenFreeMap / MapLibre — https://github.com/maplibre/maplibre-gl-js/discussions/4736
- Mapbox pricing — https://www.mapbox.com/pricing
- Vercel function limits — https://vercel.com/docs/functions/limitations
- Sembark travel CRM — https://sembark.com/solutions-for/b2c-tour-operators/
- Awwwards travel & tourism — https://www.awwwards.com/websites/travel-tourism/
