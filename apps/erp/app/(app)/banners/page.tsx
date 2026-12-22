"use client";
import ResourcePage from "@/components/ResourcePage";
export default function Page() {
  return <ResourcePage title="Banners" singular="Banner" subtitle="A top-bar announcement on every page (e.g. 'Char Dham 2027 — register interest')." endpoint="/v1/banners" module="site_content"
    columns={[{ key: "title", label: "Text" }, { key: "link", label: "Link" }, { key: "is_active", label: "Active" }]}
    fields={[{ key: "title", label: "Text", required: true, full: true }, { key: "subtitle", label: "Subtitle" }, { key: "link", label: "Link", hint: "/char-dham-2027" },
      { key: "placement", label: "Placement", type: "select", required: true, default: "top_bar", options: [{ value: "top_bar", label: "Top bar" }] },
      { key: "starts_at", label: "Starts", type: "datetime" }, { key: "ends_at", label: "Ends", type: "datetime" }, { key: "is_active", label: "Active", type: "checkbox", default: true }]} />;
}
