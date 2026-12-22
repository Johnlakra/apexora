import PageBackdrop from "@/components/PageBackdrop";
export const metadata = { title: "Thank you", robots: { index: false } };
export default async function ThankYouPlain({ searchParams }: { searchParams: Promise<{ ref?: string; wa?: string }> }) {
  const { ref, wa } = await searchParams;
  return (
    <section className="apx-screen is-center bg-night text-center text-ivory">
      <PageBackdrop src="/img/cta-night-1193.webp" />
      <div className="wrap relative max-w-2xl">
        {ref && <p className="eyebrow justify-center">Reference {ref}</p>}
        <h1 className="apx-t-h1-long apx-gap-2">Thank you.</h1>
        <p className="mt-5 text-[19px] text-ivory/80">A travel advisor will call you shortly with ideas for your trip.</p>
        {wa && wa.startsWith("https://wa.me/") && <a className="btn mt-10" href={wa} target="_blank" rel="noreferrer">Continue on WhatsApp</a>}
      </div>
    </section>
  );
}
