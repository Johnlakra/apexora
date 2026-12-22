import type { Metadata } from "next";
import { getOfferPackages } from "@/lib/api";
import PackageCard from "@/components/PackageCard";
import { EmptyState, PageHeader } from "@/components/ui/PageHeader";

export const revalidate = 300;
export const metadata: Metadata = { title: "Special offers", description: "Limited-time holiday offers from Apexora Holidays." };

export default async function OffersPage() {
  // The API only returns packages whose offer is running; the filter is a second guard against stale cache.
  const list = ((await getOfferPackages()) ?? []).filter((p) => p.offer_active !== false);
  return (
    <>
      <PageHeader eyebrow="Special offers" title="Offers worth packing for"
        intro="Seasonal specials with a special price — for a limited time only." backdrop="/img/band-coast-2000.webp" />
      <section className="wrap py-16">
        {list.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((p, i) => <PackageCard key={p.slug} p={p} priority={i < 3} />)}</div>
        ) : (
          <EmptyState title="New offers are on the way" text="There are no running offers right now. Tell us where you'd like to go and we'll find you the best price." />
        )}
      </section>
    </>
  );
}
