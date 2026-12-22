"use client";
import Link from "next/link";
import ResourcePage from "@/components/ResourcePage";
const KINDS = ["company_intro", "payment", "hold", "cancellation", "terms", "what_to_expect", "visa", "exclusions", "contact", "other"].map((k) => ({ value: k, label: k.replace("_", " ") }));
export default function Page() {
  return (
    <>
      <ResourcePage title="Policies & T&C" singular="Policy" subtitle="The fixed parts of every itinerary PDF — edit once, used everywhere. Group them into policy sets and pick a set per package."
        endpoint="/v1/policy-templates" module="policies" filter={{ key: "kind", options: KINDS }}
        columns={[{ key: "name", label: "Key" }, { key: "kind", label: "Kind" }, { key: "title", label: "Title" }]}
        fields={[{ key: "name", label: "Internal key", required: true }, { key: "kind", label: "Kind", type: "select", options: KINDS, required: true, default: "terms" },
          { key: "title", label: "Title shown to customers", required: true, full: true }, { key: "body", label: "Text (HTML allowed)", type: "textarea" },
          { key: "rows", label: "Table rows (e.g. cancellation windows)", type: "rows" }, { key: "bullets", label: "Numbered points", type: "lines" }]} />
      <p className="mt-6 text-[13px] text-muted">Policy sets: <Link className="font-bold text-navy underline" href="/policies/sets">manage sets</Link></p>
    </>
  );
}
