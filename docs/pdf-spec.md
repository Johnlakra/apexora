# Itinerary PDF Specification

Reference: the two ORN PDFs Ankita shared (Grand Tour of Europe 15N/16D, Vietnam Grand Discovery 9N/10D). We reproduce the **structure and level of detail**, in Apexora's brand and Apexora's own wording. Do not copy ORN text, prices, phone numbers or policies.

Rendering: `apps/web/app/print/quote/[token]/page.tsx`, A4 portrait, CSS paged media (`@page { size: A4; margin: 0 }`), each section starts on a new page where noted, footer on every page = section name + page number (Playwright `footerTemplate`). Fonts: Cormorant Garamond (headings, letter-spaced small caps labels like the reference) + Lato (body). Colours: Midnight `#000E25`/`#0A1F44` backgrounds for cover & dividers, Champagne Gold `#C9A45C` accents, Ivory `#FBF7EE` pages.

Data source: `quote.snapshot` (resolved package + customer selection) + `policy_set` templates + `site_setting`.

| # | Section | Content | Variable / Fixed |
|---|---|---|---|
| 1 | **Cover** | Full-bleed hero photo, journey title, label/value grid: DURATION · MAX GROUP SIZE · HOTELS (class) · VEHICLE · FLIGHTS (+ note) · ITINERARY (route string "3N London, 3N Paris…") · price block: MARKET PRICE / SAVINGS / STARTING PRICE (or "Your price for 2 adults: ₹X"); quote no., prepared for (customer name), valid until | Variable |
| 2 | **The Journey** | Editorial intro paragraph + TOUR MANAGER / TIPS / MEALS (counts B/L/D, Veg/Non-veg/Jain) / VISA facts + "Joining direct" note if applicable | Variable |
| 3 | **Trip Summary** | Day list: DAY 01 + title; on hotel-change days, hotel name, city, room, board | Variable |
| 4 | **Your Route** | Numbered city tiles with "3 NIGHTS / 1 NIGHT" and a photo each | Variable |
| 5 | **Route Map** | MapLibre map (static, animations off) with numbered gold markers, START / END labels, nights per stop, country labels | Variable |
| 6 | **Highlights** | Two-column list of experiences + food highlights | Variable |
| 7 | **Day by Day** | Per day: DAY 0X, city, B / L / D markers (filled if included, meal notes like "Packed lunch"), title, 2–4 paragraph description, image; 2 days per page | Variable (only **selected** options appear; swapped options show the chosen one) |
| 8 | **Where You'll Stay** | Per stop: CITY · N NIGHTS, hotel "or similar", room type, board — for the chosen hotel class | Variable |
| 9 | **What's Included** | Grouped per city with nights; global inclusions (visa, insurance, tour manager, tips) | Variable |
| 10 | **What's Not Included** | Bullet list | Template + package overrides |
| 11 | **What to Expect** | Hotel location, room sizes, occupancy, water, baggage, flights, weather/season notes | Template + package overrides |
| 12 | **Visa & Insurance** | Visa assistance note per country | Template |
| 13 | **EMI Plans** | Hidden until an EMI partner is signed (feature flag in settings) | Fixed (flag) |
| 14 | **Payment & Cancellation** | Payment schedule table, cancellation table, hold policy table | Fixed (policy set) |
| 15 | **Terms & Conditions** | Numbered clauses (TCS 2% for international, visa, flights, hotels, tour operations, luggage, general) | Fixed (policy set) |
| 16 | **Talk to Apexora** | Advisor name & phone (assigned sales user), WhatsApp QR (`wa.me` with quote no.), email, office address, socials | Fixed + advisor |

Rules
- Prices printed come only from `quote.price_breakdown` (server-computed).
- Missing optional data hides the label rather than printing blanks.
- Every generation stores a new `media` file and links it to the quote version; file name `Apexora-<Package-slug>-<QuoteNo>-v<N>.pdf`.
- Target: < 8 s generation, < 6 MB file (images resized to 1600px, JPEG q80).

## PDF modes (`PDF_MODE`, API setting)

- **browser** (default, used on Render's free plan): every "Download PDF" link opens the website page
  `/print/quote/{token}?print=1`. It waits for the map, fonts and images, then opens the browser's print
  dialog; the visitor chooses **Save as PDF**. The tab title (`Apexora-{slug}-{quote}-v{n}`) becomes the
  file name. Old API links (`/public/quotes/{token}/pdf`) redirect to the same page. No Chromium on the server.
- **server**: the API renders the PDF with Playwright (needs about 2 GB RAM, e.g. Render Standard) and
  stores it under `/media/pdfs`. Playwright loads `/print/quote/{token}?render=server`, which hides the
  on-screen toolbar.

## Page flow (Dec 2026)

Only the cover and the "Talk to Apexora" back page are fixed A4 sheets (`.print-sheet`, full-bleed via
`@page full { margin: 0 }`). Every other section is a `.print-section` that flows across sheets with
14 mm top/bottom page margins, so short sections share a page and long ones continue on the next sheet
instead of leaving half-empty pages. Rows, day entries, hotel cards and policy blocks never split
(`break-inside: avoid`); headings stay with their content. Flowing pages print on white. On screen the
same markup reads as one continuous document.
