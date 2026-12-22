export type Settings = {
  company: { name: string; tagline: string; logo_url: string; mark_url: string; gstin?: string };
  contact: { phone: string; whatsapp: string; email: string; address: string; city: string; hours: string; whatsapp_text: string };
  social: Record<string, string>;
  seo: { default_title: string; default_description: string };
  analytics: { ga4_id?: string; meta_pixel_id?: string };
  pricing: { show_emi: boolean; tcs_percent: number; gst_percent: number };
};
export type SiteData = {
  settings: Settings;
  banners: { title: string; subtitle?: string; link?: string; placement: string }[];
  navigation: { key: string; name: string; destinations: { name: string; slug: string }[] }[];
};
export type Destination = {
  id: number; name: string; slug: string; country?: string; tagline?: string; summary?: string; hero_url?: string; card_url?: string;
  best_months: number[]; lat?: number; lng?: number; zoom: number; is_international: boolean; package_count?: number;
  seo_title?: string; seo_description?: string;
};
export type PackageCard = {
  id: number; title: string; slug: string; subtitle?: string; nights: number; days: number; trip_type: string; themes: string[];
  accent: string; card_url?: string; hero_url?: string; destination_name?: string; destination_slug?: string; route: string;
  countries: number; starting_price_paise?: number | null; market_price_paise?: number | null; flights_included: boolean;
  // Round 2 (optional so an older API still type-checks at runtime)
  offer_label?: string | null; offer_starts_at?: string | null; offer_ends_at?: string | null; offer_active?: boolean;
  brochure_mode?: "generated" | "uploaded" | null; brochure_image?: string | null; brochure_tagline?: string | null;
  departure_cities?: string[] | null; brochure_inclusions?: string[] | null;
};
export type Stop = { order: number; city: string; country?: string; lat: number; lng: number; nights: number; image_url?: string | null; optional?: boolean };
export type Day = { day_number: number; stop_order?: number | null; title: string; description?: string | null; meal_b: boolean; meal_l: boolean; meal_d: boolean; meal_note?: string | null; image_url?: string | null };
export type Hotel = { stop_order: number; hotel_class: number; name: string; room_type?: string | null; board?: string | null; or_similar: boolean };
export type Option = { key: string; label: string; description?: string | null; category: string; day_number?: number | null; stop_order?: number | null;
  price_adult_paise: number; price_child_paise?: number | null; default_selected: boolean; group_key?: string | null; adds_stop?: { city: string; lat: number; lng: number; nights: number } | null };
export type Price = { hotel_class: number; market_price_paise: number; selling_price_paise: number; child_with_bed_paise?: number | null; child_without_bed_paise?: number | null; infant_paise?: number | null; single_supplement_paise?: number | null };
export type Departure = { id: number; start_date: string; end_date?: string | null; seats_total?: number | null; seats_booked?: number; seats_left?: number | null; price_delta_paise: number; status: string };
export type PublicDeparture = {
  id: number; start_date: string; end_date: string; seats_total: number | null; seats_left: number | null; status: string;
  price_delta_paise: number; from_price_paise: number | null; market_price_paise: number | null; package: PackageCard;
};
export type Testimonial = {
  id: number; name: string; city: string | null; trip: string | null; quote: string; rating: number; image_url: string | null;
  video_url: string | null; photos: string[]; travel_month: string | null; package_slug?: string | null; package_title?: string | null;
  destination_slug?: string | null; destination_name?: string | null;
};
export type TestimonialPage = { items: Testimonial[]; total: number; page: number; page_size: number };
export type MomentPhoto = { url: string; name?: string | null; trip?: string | null; travel_month?: string | null; package_slug?: string | null; testimonial_id?: number | null };
export type Policy = { kind: string; title: string; body?: string | null; rows?: { label: string; value: string }[] | null; bullets?: string[] | null };
export type PackageDetail = PackageCard & {
  journey_intro?: string; max_group_size?: number; vehicle?: string; flights_note?: string; tour_manager?: string; tips_note?: string;
  meals_summary?: string; diet_options: string[]; visa_note?: string; joining_note?: string; highlights: string[]; food_highlights: string[];
  what_to_expect: string[]; gallery: string[]; seo_title?: string; seo_description?: string; is_international: boolean;
  stops: Stop[]; itinerary: Day[]; hotels: Hotel[]; inclusions: { stop_order?: number | null; text: string }[]; exclusions: { text: string }[];
  options: Option[]; prices: Price[]; departures: Departure[]; policies: Policy[]; faqs: { question: string; answer: string }[];
  testimonials?: Testimonial[];
};
export type Section = { id: number; type: string; label?: string; props: Record<string, any> };
export type PageData = { slug: string; title: string; seo_title?: string; seo_description?: string; sections: Section[] };
export type Breakdown = {
  hotel_class: number; lines: { label: string; qty: number; unit_paise: number; amount_paise: number; kind: string }[];
  market_total_paise: number; savings_paise: number; subtotal_paise: number; gst_percent: number; gst_paise: number;
  tcs_percent: number; tcs_paise: number; total_paise: number; per_person_paise: number; selected_options: string[];
  travellers: { adults: number; children_with_bed: number; children_without_bed: number; infants: number };
};
