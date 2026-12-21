import PageBackdrop from "@/components/PageBackdrop";
export const metadata = { title: "Thank you", robots: { index: false } };
export default async function ThankYouPlain({ searchParams }: { searchParams: Promise<{ ref?: string; wa?: string }> }) {
  const { ref, wa } = await searchParams;
  return (
    <section className="relative min-h-[100svh] overflow-hidden bg-night pb-24 pt-40 text-center text-ivory">
      <PageBackdrop src="/img/cta-night-1193.webp" />
      <div className="wrap relative max-w-2xl">
        {ref && <p className="eyebrow justify-center">Reference {ref}</p>}
        <h1 className="mt-5 text-[clamp(48px,7vw,92px)]">Thank you.</h1>
        <p className="mt-5 text-[19px] text-ivory/80">A travel advisor will call you shortly with ideas for your trip.</p>
        {wa && wa.startsWith("https://wa.me/") && <a className="btn mt-10" href={wa} target="_blank" rel="noreferrer">Continue on WhatsApp</a>}
      </div>
    </section>
  );
}
