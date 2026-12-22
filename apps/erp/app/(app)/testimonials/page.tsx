"use client";
import { useQuery } from "@tanstack/react-query";
import { Camera } from "lucide-react";
import { api } from "@/lib/api";
import ResourcePage, { thumb } from "@/components/ResourcePage";
import SiteHealthBanner from "@/components/SiteHealthBanner";
import { usePackageOptions } from "@/lib/packageOptions";

const monthLabel = (m?: string | null) => {
  if (!m) return "";
  const d = /^\d{4}-\d{2}$/.test(m) ? new Date(`${m}-01T00:00:00`) : null;
  return d ? d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }) : m;
};

export default function Page() {
  const pkgs = usePackageOptions({ visibility: "public" });
  const dests = useQuery({ queryKey: ["dest-options"], queryFn: () => api("/v1/destinations?page_size=200") });
  const pkgOptions = (pkgs.data ?? []).map((p) => ({ value: p.id, label: p.title }));
  const destOptions = (dests.data?.items ?? []).map((d: any) => ({ value: d.id, label: d.name }));
  return (
    <ResourcePage title="Testimonials" singular="Review" endpoint="/v1/testimonials" module="site_content"
      subtitle="Customer reviews with their trip photos. Published reviews show on the homepage, the package page and the photo gallery."
      top={<SiteHealthBanner watch={["testimonials", "traveller_moments"]} />}
      emptyText="Add your first happy customer — their words and a few trip photos build trust faster than anything else."
      filter={{ key: "package_id", label: "Package", options: pkgOptions.map((o: any) => ({ value: String(o.value), label: o.label })) }}
      columns={[
        { key: "image_url", label: "", render: thumb("image_url"), className: "w-16" },
        { key: "name", label: "Customer", render: (r) => <><p className="font-bold">{r.name}</p><p className="text-[12px] text-muted">{[r.city, monthLabel(r.travel_month)].filter(Boolean).join(" · ")}</p></> },
        { key: "trip", label: "Trip", render: (r) => r.package_title ?? r.trip ?? r.destination_name ?? "—" },
        { key: "rating", label: "Rating", render: (r) => <span className="text-gold" aria-label={`${r.rating} stars`}>{"★".repeat(r.rating)}</span> },
        { key: "photos", label: "Photos", render: (r) => r.photos?.length ? <span className="inline-flex items-center gap-1"><Camera className="h-3.5 w-3.5 text-gold" />{r.photos.length}</span> : <span className="text-muted">—</span> },
        { key: "is_published", label: "On website" },
      ]}
      fields={[
        { key: "name", label: "Customer name", required: true },
        { key: "city", label: "City", placeholder: "Delhi" },
        { key: "rating", label: "Rating", type: "stars", default: 5 },
        { key: "travel_month", label: "Travelled in", type: "month" },
        { key: "quote", label: "What they said", type: "textarea", required: true, placeholder: "Copy their WhatsApp message or Google review here" },
        { key: "package_id", label: "Which package?", type: "select", options: pkgOptions, placeholder: "— Not linked —", hint: "shows this review on that package page" },
        { key: "destination_id", label: "Or which destination?", type: "select", options: destOptions, placeholder: "— Not linked —" },
        { key: "trip", label: "Trip name (if not linked)", placeholder: "Bali honeymoon" },
        { key: "image_url", label: "Traveller photo", type: "image", tag: "testimonials", hint: "(their face — optional)" },
        { key: "photos", label: "Trip photos", type: "images", tag: "testimonials", hint: "(add 3–6 for the homepage gallery)" },
        { key: "video_url", label: "Video / Instagram reel link", placeholder: "https://…", full: true },
        { key: "is_published", label: "Show on website", type: "checkbox", default: true },
        { key: "sort_order", label: "Order", type: "number", hint: "(lower shows first)" },
      ]}
      toForm={(r) => ({ ...r, photos: r.photos ?? [], package_id: r.package_id ?? "", destination_id: r.destination_id ?? "", travel_month: r.travel_month ?? "" })}
      fromForm={(f) => {
        const { package_title, package_slug, destination_name, created_at, updated_at, ...rest } = f;
        return { ...rest, rating: Number(f.rating) || 5, package_id: f.package_id ? Number(f.package_id) : null, destination_id: f.destination_id ? Number(f.destination_id) : null, travel_month: f.travel_month || null };
      }} />
  );
}
