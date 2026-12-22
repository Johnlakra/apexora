"use client";
import ResourcePage from "@/components/ResourcePage";
export default function Page() {
  return <ResourcePage title="Hotels" singular="Hotel" subtitle="Hotel library for quick selection in packages." endpoint="/v1/hotels" module="hotels"
    columns={[{ key: "name", label: "Hotel" }, { key: "city", label: "City" }, { key: "country", label: "Country" }, { key: "star_class", label: "Class", render: (r) => `${r.star_class}★` }]}
    fields={[{ key: "name", label: "Name", required: true }, { key: "city", label: "City", required: true }, { key: "country", label: "Country" },
      { key: "star_class", label: "Star class", type: "select", required: true, default: "4", options: [3, 4, 5].map((n) => ({ value: n, label: `${n}★` })) },
      { key: "address", label: "Address", full: true }, { key: "website", label: "Website" }, { key: "image_url", label: "Image", type: "image" }]}
    fromForm={(f) => ({ ...f, star_class: Number(f.star_class) })} />;
}
