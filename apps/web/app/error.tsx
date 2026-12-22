"use client";
import Link from "next/link";

/** Shown when the API is unreachable (e.g. waking up from sleep) and there is no cached page to fall back to. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="grid min-h-[80svh] place-items-center bg-night px-5 pt-32 pb-20 text-center text-ivory">
      <div className="max-w-xl">
        <p className="eyebrow justify-center">One moment</p>
        <h1 className="mt-4 text-[clamp(40px,7vw,72px)]">We&apos;re waking up our servers</h1>
        <p className="mt-4 text-[17px] text-ivory/80">This can take up to a minute the first time. Please try again — your details are safe.</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={reset} className="btn">Try again</button>
          <Link href="/" className="btn btn-ghost">Go to the homepage</Link>
        </div>
      </div>
    </section>
  );
}
