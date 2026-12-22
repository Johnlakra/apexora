"use client";
import ResourcePage, { thumb } from "@/components/ResourcePage";
export default function Page() {
  return <ResourcePage title="Destinations" singular="Destination" subtitle="Countries and regions shown in the website menu and 'Where will you go next'." endpoint="/v1/destinations" module="destinations"
    columns={[{ key: "card_url", label: "", render: thumb("card_url") }, { key: "name", label: "Name" }, { key: "region_key", label: "Region" }, { key: "tagline", label: "Tagline" }, { key: "sort_order", label: "Order" }, { key: "is_published", label: "Live" }]}
    fields={[
      { key: "name", label: "Name", required: true }, { key: "region_key", label: "Region", type: "select", required: true, options: [{ value: "international", label: "International" }, { value: "domestic", label: "India" }] },
      { key: "country", label: "Country" }, { key: "slug", label: "URL slug", hint: "auto if blank" }, { key: "tagline", label: "Tagline", full: true },
      { key: "summary", label: "Summary", type: "textarea" }, { key: "card_url", label: "Card image", type: "image" }, { key: "hero_url", label: "Hero image", type: "image" },
      { key: "best_months", label: "Best months", type: "months" }, { key: "lat", label: "Latitude", type: "number" }, { key: "lng", label: "Longitude", type: "number" },
      { key: "zoom", label: "Map zoom", type: "number", default: 5 }, { key: "sort_order", label: "Sort order", type: "number" }, { key: "is_published", label: "Published on website", type: "checkbox" },
      { key: "seo_title", label: "SEO title" }, { key: "seo_description", label: "SEO description", type: "textarea" },
    ]} />;
}
