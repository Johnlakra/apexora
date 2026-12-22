/** Staff-preview chrome. Sits outside the brochure canvas, so it never appears in PNG/JPG exports, and is hidden in print/PDF. */
export function PreviewRibbon() {
  return (
    <div role="status" className="bro-preview-ribbon pointer-events-none fixed bottom-3 left-3 z-[60] rounded-full bg-[#8a1c1c]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-white shadow-lg print:hidden">
      Preview — not published
    </div>
  );
}

export function PreviewExpired() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-night px-6 text-center text-ivory">
      <div className="max-w-md">
        <p className="text-[12px] font-bold uppercase tracking-[0.2em] text-gold2">Brochure preview</p>
        <h1 className="mt-3 font-serif text-3xl">This preview link has expired</h1>
        <p className="mt-3 text-[15px] text-ivory/80">Preview links last 30 minutes. Open it again from the ERP to get a fresh link.</p>
      </div>
    </main>
  );
}
