import type { Metadata } from "next";
import Link from "next/link";
import { getTestimonials } from "@/lib/api";
import ReviewCard from "@/components/reviews/ReviewCard";
import { Chips, EmptyState, PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Traveller reviews", description: "Reviews and trip photos from Apexora Holidays travellers." };

const PAGE_SIZE = 24;
const CHIP_SOURCE_SIZE = 100;

type Search = { destination?: string; photos?: string; page?: string };

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const destination = sp.destination || undefined;
  const withPhotos = sp.photos === "1";
  const page = Math.max(1, Number(sp.page) || 1);
  const [list, all] = await Promise.all([
    getTestimonials({ destination, with_photos: withPhotos || undefined, page, page_size: PAGE_SIZE }),
    getTestimonials({ page_size: CHIP_SOURCE_SIZE }),
  ]);
  // Destination chips only for destinations that actually have reviews.
  const dests = new Map<string, string>();
  for (const t of all?.items ?? []) if (t.destination_slug) dests.set(t.destination_slug, t.destination_name ?? t.destination_slug);
  const href = (p: Partial<Search>) => {
    const q = new URLSearchParams();
    const next = { destination, photos: withPhotos ? "1" : undefined, ...p };
    if (next.destination) q.set("destination", next.destination);
    if (next.photos) q.set("photos", next.photos);
    if (next.page && next.page !== "1") q.set("page", next.page);
    const s = q.toString();
    return s ? `/reviews?${s}` : "/reviews";
  };
  const items = list?.items ?? [];
  const pages = list ? Math.max(1, Math.ceil(list.total / list.page_size)) : 1;

  return (
    <>
      <PageHeader eyebrow="Reviews" title="From our travellers" intro="Honest words and real photos from people who travelled with Apexora.">
        <Chips label="Destination" active={destination ?? ""}
          items={[{ key: "", label: "All", href: href({ destination: undefined, page: undefined }) },
            ...[...dests].map(([slug, name]) => ({ key: slug, label: name, href: href({ destination: slug, page: undefined }) }))]} />
        <div className="mt-4">
          <Link href={href({ photos: withPhotos ? undefined : "1", page: undefined })} scroll={false} aria-pressed={withPhotos}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[14px] font-bold ${withPhotos ? "border-gold bg-gold text-night" : "border-gold2/30 text-gold2"}`}>
            {withPhotos ? "✓ " : ""}With photos only
          </Link>
        </div>
      </PageHeader>
      <section className="wrap py-16">
        {items.length ? (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">{items.map((t) => <ReviewCard key={t.id} t={t} />)}</div>
        ) : (
          <EmptyState title="No reviews here yet" text="Be among the first — and in the meantime, tell us about the trip you have in mind." />
        )}
        {pages > 1 && (
          <nav aria-label="Pages" className="mt-12 flex items-center justify-center gap-3">
            {page > 1 && <Link className="btn btn-dark" href={href({ page: String(page - 1) })}>← Newer</Link>}
            <span className="text-[14px] text-muted">Page {page} of {pages}</span>
            {page < pages && <Link className="btn btn-dark" href={href({ page: String(page + 1) })}>Older →</Link>}
          </nav>
        )}
      </section>
    </>
  );
}
