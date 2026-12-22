"use client";
import { formatINR } from "@apexora/shared";
import ResourcePage from "@/components/ResourcePage";
const CATS = ["sightseeing", "adventure", "food", "culture", "pilgrimage", "shopping", "transfer", "upgrade"].map((c) => ({ value: c, label: c }));
export default function Page() {
  return <ResourcePage title="Activities" singular="Activity" subtitle="Reusable add-ons you can attach to any package." endpoint="/v1/activities" module="activities" filter={{ key: "category", options: CATS }}
    columns={[{ key: "name", label: "Activity" }, { key: "category", label: "Category" }, { key: "city", label: "City" }, { key: "default_price_paise", label: "Price", render: (r) => formatINR(r.default_price_paise) }]}
    fields={[{ key: "name", label: "Name", required: true }, { key: "category", label: "Category", type: "select", options: CATS, default: "sightseeing" }, { key: "city", label: "City" },
      { key: "default_price_paise", label: "Default price ₹ (per adult)", type: "money" }, { key: "description", label: "Description", type: "textarea" }, { key: "image_url", label: "Image", type: "image" }]} />;
}
