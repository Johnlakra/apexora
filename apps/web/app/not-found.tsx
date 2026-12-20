import Link from "next/link";
export default function NotFound() {
  return (
    <section className="grid min-h-[100svh] place-items-center bg-night px-6 text-center text-ivory">
      <div><p className="eyebrow justify-center">404</p><h1 className="mt-4 text-[80px]">Off the map</h1>
        <p className="mt-3 text-soft">This page has wandered off. Let&apos;s get you back on route.</p>
        <Link href="/" className="btn mt-8">Back to home</Link></div>
    </section>
  );
}
