"""Platform seed: modules, roles + permission matrix (docs/rbac.md), regions, destinations, policy templates,
site settings and homepage sections. Idempotent — safe to run many times."""

MODULES = [
    # key, name, group, supports_scope
    ("dashboard", "Dashboard", "Overview", False),
    ("leads", "Leads & Enquiries", "CRM", True),
    ("quotes", "Quotes & Itineraries", "CRM", True),
    ("customers", "Customers", "CRM", True),
    ("tasks", "Tasks & Reminders", "CRM", True),
    ("suppliers", "Suppliers", "CRM", False),
    ("packages", "Packages", "Catalogue", False),
    ("destinations", "Destinations", "Catalogue", False),
    ("activities", "Activities", "Catalogue", False),
    ("hotels", "Hotels", "Catalogue", False),
    ("policies", "Policies & T&C", "Catalogue", False),
    ("site_content", "Website Content", "Website", False),
    ("media", "Media Library", "Website", False),
    ("settings", "Settings", "Admin", False),
    ("users", "Users", "Admin", False),
    ("roles", "Roles & Permissions", "Admin", False),
    ("audit_log", "Audit Log", "Admin", False),
]

ALL = "l v c u d x p a"
CRUD = "l v c u d"

# role -> {module: (letters, scope)}
ROLES = {
    "Super Admin": {"_superuser": True, "_description": "Full access to everything."},
    "Admin": {
        "_description": "Runs the business: all CRM, catalogue and website modules.",
        "dashboard": ("v", "all"), "leads": (ALL, "all"), "quotes": (ALL, "all"), "customers": (ALL, "all"),
        "packages": (ALL, "all"), "destinations": (ALL, "all"), "activities": (ALL, "all"), "hotels": (ALL, "all"),
        "policies": (ALL, "all"), "site_content": (ALL, "all"), "media": (ALL, "all"), "settings": ("v u", "all"),
        "users": ("l v", "all"), "roles": ("l v", "all"), "audit_log": ("l v", "all"),
        "tasks": (ALL, "all"), "suppliers": (ALL, "all"),
    },
    "Sales Executive": {
        "_description": "Works assigned leads, builds quotes and sends itineraries.",
        "dashboard": ("v", "own"), "leads": ("l v c u", "own"), "quotes": ("l v c u", "own"),
        "customers": ("l v c u", "own"), "packages": ("l v", "all"), "destinations": ("l v", "all"),
        "activities": ("l v", "all"), "hotels": ("l v", "all"), "policies": ("v", "all"), "media": ("l v c", "all"),
        "tasks": (CRUD, "own"), "suppliers": ("l v c u", "all"),
    },
    "Content Editor": {
        "_description": "Manages packages, destinations and website content.",
        "packages": ("l v c u p", "all"), "destinations": ("l v c u p", "all"), "activities": ("l v c u", "all"),
        "hotels": ("l v c u", "all"), "policies": ("l v u", "all"), "site_content": ("l v c u d p", "all"),
        "media": (ALL, "all"), "tasks": (CRUD, "own"),
    },
}
# Modules added after launch: seeded into existing roles that do not have a row for them yet (never overwrites).
ADDED_MODULES = ("tasks", "suppliers")
LETTERS = {"l": "list", "v": "view", "c": "create", "u": "update", "d": "delete", "x": "export", "p": "publish", "a": "assign"}

REGIONS = [("international", "International", 1), ("domestic", "India", 2)]

# name, slug, region, country, tagline, lat, lng, zoom, best months, image key
DESTINATIONS = [
    ("Europe & UK", "europe-uk", "international", "Europe", "Castles, Alps and canals in one sweep", 48.5, 8.0, 3.6, [4, 5, 6, 9, 10], "europe"),
    ("Vietnam", "vietnam", "international", "Vietnam", "Karst bays, lantern towns, island sunsets", 16.0, 106.5, 4.6, [10, 11, 12, 1, 2, 3, 4], "vietnam"),
    ("Thailand", "thailand", "international", "Thailand", "Temples by day, island-hopping by night", 13.7563, 100.5018, 5.0, [11, 12, 1, 2, 3], "thailand"),
    ("Dubai", "dubai", "international", "United Arab Emirates", "Skylines, dunes and desert stars", 25.2048, 55.2708, 8.5, [11, 12, 1, 2, 3], "dubai"),
    ("Singapore", "singapore", "international", "Singapore", "Garden city of light shows and street food", 1.3521, 103.8198, 10.5, [2, 3, 4, 7, 8], "singapore"),
    ("Malaysia", "malaysia", "international", "Malaysia", "Twin towers, highlands and Langkawi beaches", 4.2105, 101.9758, 5.2, [12, 1, 2, 3, 6, 7], "malaysia"),
    ("Bali", "bali", "international", "Indonesia", "Rice terraces, cliff temples, villa calm", -8.4095, 115.1889, 8.8, [4, 5, 6, 7, 8, 9], "bali"),
    ("Japan", "japan", "international", "Japan", "Sakura, bullet trains and old Kyoto", 36.2048, 138.2529, 4.8, [3, 4, 10, 11], "japan"),
    ("Char Dham", "char-dham", "domestic", "India", "Yamunotri, Gangotri, Kedarnath, Badrinath", 30.73, 78.95, 7.2, [5, 6, 9, 10], "chardham"),
    ("Kerala", "kerala", "domestic", "India", "Backwaters, tea hills and Ayurveda", 10.8505, 76.2711, 6.8, [9, 10, 11, 12, 1, 2, 3], "kerala"),
    ("Kashmir", "kashmir", "domestic", "India", "Shikaras, meadows and snow peaks", 34.0837, 74.7973, 7.0, [4, 5, 6, 12, 1, 2], "kashmir"),
    ("Rajasthan", "rajasthan", "domestic", "India", "Forts, palaces and desert camps", 26.9124, 74.2179, 5.8, [10, 11, 12, 1, 2, 3], "rajasthan"),
    ("Himachal", "himachal", "domestic", "India", "Pine valleys from Shimla to Manali", 31.9, 77.1, 7.0, [4, 5, 6, 12, 1], "himachal"),
    ("Goa", "goa", "domestic", "India", "Sun, sand and Portuguese lanes", 15.2993, 74.124, 9.0, [11, 12, 1, 2], "goa"),
    ("Northeast", "northeast", "domestic", "India", "Living root bridges, tea and monasteries", 26.2006, 92.9376, 5.8, [10, 11, 12, 1, 2, 3, 4], "northeast"),
]

DRAFT = "DRAFT wording — replace with Apexora's final policy in ERP › Catalogue › Policies."

POLICY_TEMPLATES = [
    # key (name), kind, title, body, rows, bullets
    ("company-intro", "company_intro", "About Apexora Holidays",
     "<p>Apexora Holidays plans premium international and India journeys for Indian travellers — with Indian meals, "
     "Hindi and English speaking tour managers and on-ground partners in every destination.</p>", None, None),
    ("payment-standard", "payment", "Payment schedule", f"<p><em>{DRAFT}</em></p>",
     [{"label": "At booking", "value": "25% of tour cost (min. ₹25,000 per person)"},
      {"label": "45 days before travel", "value": "50% of tour cost"},
      {"label": "21 days before travel", "value": "Balance amount"}], None),
    ("hold-standard", "hold", "Hold policy", None,
     [{"label": "Hold available", "value": "Yes"}, {"label": "Hold deposit", "value": "₹10,000"},
      {"label": "Hold duration", "value": "24 hours"},
      {"label": "Adjustment", "value": "Adjusted against your first instalment when you confirm"}], None),
    ("cancellation-international", "cancellation", "Cancellation policy",
     "<p>Charges are calculated on the final tour cost. Visa fees, once paid, are non-refundable.</p>",
     [{"label": "60+ days before travel", "value": "10% of tour cost"},
      {"label": "30–59 days before travel", "value": "25% of tour cost"},
      {"label": "15–29 days before travel", "value": "50% of tour cost"},
      {"label": "Within 14 days / no-show", "value": "100% of tour cost"}], None),
    ("cancellation-domestic", "cancellation", "Cancellation policy", None,
     [{"label": "30+ days before travel", "value": "10% of tour cost"},
      {"label": "15–29 days before travel", "value": "25% of tour cost"},
      {"label": "7–14 days before travel", "value": "50% of tour cost"},
      {"label": "Within 7 days / no-show", "value": "100% of tour cost"}], None),
    ("terms-international", "terms", "Terms & Conditions", f"<p><em>{DRAFT}</em></p>", None, [
        "Tax Collected at Source (TCS): 2% of the tour cost is collected on overseas tour packages as per Indian income-tax rules and can be adjusted in your income-tax return. A higher rate may apply if PAN is inoperative.",
        "Passports must be valid for at least six months beyond your return date. Visa approval is at the sole discretion of the embassy; Apexora assists with documentation but cannot guarantee approval.",
        "Flights, schedules and routings are subject to airline changes. Fare differences arising from date or airline changes are payable by the guest.",
        "Hotels mentioned are confirmed or similar category. Standard check-in is around 2–3 PM and check-out around 11 AM.",
        "Itineraries may change because of weather, safety or operational reasons; equivalent alternatives are arranged wherever possible. Unused services are non-refundable.",
        "Prices are based on twin sharing and the exchange rate at the time of quotation; currency movements before final payment may change land costs.",
        "By paying a deposit you accept these terms and the payment and cancellation policies.",
    ]),
    ("terms-domestic", "terms", "Terms & Conditions", f"<p><em>{DRAFT}</em></p>", None, [
        "A government ID (Aadhaar, passport, voter ID or driving licence) is required for every traveller at check-in.",
        "Hotels mentioned are confirmed or similar category. Room heaters, early check-in and late check-out are subject to availability.",
        "Road conditions, landslides, weather or government advisories can change the itinerary; additional costs from such events are payable directly.",
        "Unused services are non-refundable.",
        "By paying a deposit you accept these terms and the payment and cancellation policies.",
    ]),
    ("terms-chardham", "terms", "Yatra terms", f"<p><em>{DRAFT}</em></p>", None, [
        "Char Dham Yatra registration (free, mandatory) is completed for every pilgrim before travel at registrationandtouristcare.uk.gov.in. Please keep your registration QR with you.",
        "Temple opening and closing dates are announced by the temple committees; departures move if official dates change.",
        "Pony, palki and helicopter services at Kedarnath and Yamunotri are optional and paid directly unless stated as included. Helicopter tickets require a Yatra registration number.",
        "A medical fitness check is strongly recommended for pilgrims above 55 years or with heart, lung or blood-pressure conditions.",
        "Mountain roads can close because of landslides or snow; extra nights or route changes are charged at actuals.",
    ]),
    ("what-to-expect-international", "what_to_expect", "What to expect", None, None, [
        "Hotels may be outside city centres to keep group travel comfortable and fares fair.",
        "Maximum three adults per room; the third bed is usually a rollaway.",
        "Indian breakfast, lunch and dinner on most days, with Veg, Non-veg and Jain choices.",
        "One check-in bag and one cabin bag per person on coaches.",
        "Tap water rules vary by country — your tour manager will brief you on arrival.",
    ]),
    ("what-to-expect-chardham", "what_to_expect", "What to expect", None, None, [
        "Long mountain drives (6–9 hours) on hill roads; carry motion-sickness tablets.",
        "Kedarnath involves a 16–18 km trek each way from Gaurikund (ponies, palkis or helicopter available).",
        "Simple, clean hotels and camps at high altitude; hot water may be on request.",
        "Pure vegetarian satvik meals throughout the Yatra.",
        "Carry warm layers even in May–June; mornings at the temples are cold.",
    ]),
    ("visa-assist", "visa", "Visa & insurance",
     "<p>Our visa desk prepares your checklist, cover letter, hotel and flight documents and books your appointment. "
     "Travel insurance is included for guests up to 60 years; guests above 60 pay a small additional premium.</p>", None, None),
    ("contact", "contact", "Talk to Apexora", "<p>Your travel advisor is one call or WhatsApp away.</p>", None, None),
]

POLICY_SETS = {
    "International default": ["company-intro", "what-to-expect-international", "visa-assist", "payment-standard",
                              "hold-standard", "cancellation-international", "terms-international", "contact"],
    "Domestic default": ["company-intro", "payment-standard", "hold-standard", "cancellation-domestic", "terms-domestic", "contact"],
    "Char Dham Yatra": ["company-intro", "what-to-expect-chardham", "payment-standard", "hold-standard",
                        "cancellation-domestic", "terms-chardham", "contact"],
}

HOME_SECTIONS = [
    ("hero", "Hero", {
        "eyebrow": "Custom holidays, crafted for you",
        "title": "Aspire to create memorable experiences.",
        "subtitle": "Tailor-made journeys across Europe, Southeast Asia, Dubai and the best of India, planned end to end by specialists who know every stop.",
        "primary_cta": {"label": "Plan my holiday", "href": "/plan-my-trip"},
        "secondary_cta": {"label": "Explore destinations", "href": "/destinations"},
        "image_url": "/img/hero-backdrop-1193.webp", "video_url": None, "show_globe": True, "show_search": True,
    }),
    ("destination_rail", "Where will you go next", {
        "eyebrow": "Destinations", "title": "Where will you go next?",
        "subtitle": "Eight countries abroad, seven corners of India.", "region": None,
    }),
    ("signature_journeys", "Signature journeys", {
        "eyebrow": "Signature journeys", "title": "Itineraries we're proud of",
        "package_slugs": ["grand-europe-15n", "vietnam-grand-discovery-9n", "char-dham-yatra-9n"], "limit": 6,
    }),
    ("assurance", "Apexora Assurance", {
        "eyebrow": "Apexora Assurance", "title": "Travel the way Indian families like to travel",
        "items": [
            {"icon": "utensils", "title": "Indian meals", "text": "Veg, Non-veg and Jain choices on most days."},
            {"icon": "languages", "title": "Hindi & English tour managers", "text": "A familiar voice from arrival to airport."},
            {"icon": "stamp", "title": "Visa desk", "text": "Checklist, cover letter and appointment handled for you."},
            {"icon": "message-circle", "title": "24×7 WhatsApp", "text": "One message reaches your advisor, anywhere."},
            {"icon": "receipt", "title": "Only 2% TCS", "text": "On overseas packages booked through us — adjustable in your ITR."},
        ],
    }),
    ("spotlight", "Char Dham 2027", {
        "eyebrow": "Char Dham Yatra 2027", "title": "The Yatra opens in May. Seats go in March.",
        "text": "Temple dates are announced on Basant Panchami and Maha Shivratri. Register your interest now and we'll hold your preferred dates the day bookings open.",
        "cta": {"label": "Register interest", "href": "/char-dham-2027"}, "image_url": "/img/band-chardham-1345.webp",
    }),
    ("why_us", "Why Apexora", {
        "eyebrow": "Why Apexora", "title": "A specialist, not a search engine",
        "items": [
            {"title": "Destination specialists", "text": "Advisors who have travelled the routes they sell.", "image_url": "/img/why-specialist-900.webp"},
            {"title": "Tailored, not templated", "text": "Change hotels, nights or activities and see the price instantly.", "image_url": "/img/why-tailor-900.webp"},
            {"title": "Support that answers", "text": "A real person on WhatsApp before, during and after your trip.", "image_url": "/img/why-support-900.webp"},
        ],
    }),
    ("testimonials", "Testimonials", {"eyebrow": "Travellers", "title": "Stories from the road"}),
    ("cta", "Final CTA", {
        "title": "Tell us where. We'll handle the rest.",
        "text": "Share a few details and receive a personalised itinerary PDF in minutes.",
        "cta": {"label": "Plan my trip", "href": "/plan-my-trip"}, "image_url": "/img/cta-night-1193.webp",
    }),
]

CHARDHAM_SECTIONS = [
    ("hero", "Hero", {"eyebrow": "Char Dham Yatra 2027", "title": "Yamunotri · Gangotri · Kedarnath · Badrinath",
                      "subtitle": "Expected to open from 9 May 2027 (Akshaya Tritiya). Official dates are announced on 11 February and 6 March 2027.",
                      "primary_cta": {"label": "Register interest", "href": "#enquire"}, "image_url": "/img/dest-chardham-1000.webp"}),
    ("signature_journeys", "Yatra packages", {"title": "Yatra itineraries", "package_slugs": ["char-dham-yatra-9n", "tungnath-chopta-4n"]}),
    ("rich_text", "How registration works", {"title": "Registration, simplified",
     "html": "<p>Every pilgrim must register (free) on the Uttarakhand Tourism portal. Share your ID details with us and we complete it for your whole group, then send each pilgrim their QR pass.</p>"}),
]
