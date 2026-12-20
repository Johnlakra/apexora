"use client";
import ResourcePage from "@/components/ResourcePage";
export default function Page() {
  return <ResourcePage title="Testimonials" subtitle="Shown in the homepage 'Stories from the road' section." endpoint="/v1/testimonials" module="site_content"
    columns={[{ key: "name", label: "Name" }, { key: "trip", label: "Trip" }, { key: "rating", label: "Rating", render: (r) => "★".repeat(r.rating) }, { key: "is_published", label: "Live" }]}
    fields={[{ key: "name", label: "Name", required: true }, { key: "city", label: "City" }, { key: "trip", label: "Trip" },
      { key: "rating", label: "Rating", type: "select", required: true, default: "5", options: [5, 4, 3, 2, 1].map((n) => ({ value: n, label: `${n} stars` })) },
      { key: "quote", label: "Review", type: "textarea" }, { key: "image_url", label: "Photo", type: "image" }, { key: "video_url", label: "Video / reel URL" },
      { key: "sort_order", label: "Order", type: "number" }, { key: "is_published", label: "Published", type: "checkbox", default: true }]}
    fromForm={(f) => ({ ...f, rating: Number(f.rating) })} />;
}
