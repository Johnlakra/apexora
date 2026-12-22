"use client";
import ResourcePage from "@/components/ResourcePage";
const SCOPES = [{ value: "global", label: "Website (global)" }, { value: "destination", label: "Destination" }, { value: "package", label: "Package" }];
export default function Page() {
  return <ResourcePage title="FAQs" singular="FAQ" subtitle="Global FAQs, or attach to a destination/package by its ID." endpoint="/v1/faqs" module="site_content" filter={{ key: "scope", options: SCOPES }}
    columns={[{ key: "question", label: "Question" }, { key: "scope", label: "Shown on" }, { key: "ref_id", label: "Ref ID" }, { key: "is_published", label: "Live" }]}
    fields={[{ key: "question", label: "Question", required: true, full: true }, { key: "answer", label: "Answer", type: "textarea" },
      { key: "scope", label: "Shown on", type: "select", options: SCOPES, required: true, default: "global" }, { key: "ref_id", label: "Destination / package ID", type: "number" },
      { key: "sort_order", label: "Order", type: "number" }, { key: "is_published", label: "Published", type: "checkbox", default: true }]} />;
}
