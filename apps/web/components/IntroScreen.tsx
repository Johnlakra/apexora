"use client";
import { useEffect, useRef } from "react";

/**
 * First-visit intro (from the Apexora prototype): counting loader, gold globe reveal, "Apexora" wordmark,
 * HOLIDAYS rule, tagline, then a curtain lift into the hero.
 * - The markup is server-rendered so it covers the page before hydration.
 * - An inline script in the root layout decides before first paint whether to show it
 *   (once per browser session, not on itinerary/print/thank-you pages, not for reduced-motion users)
 *   and sets a safety timer so the page can never stay covered.
 * - When it finishes, <html> gets `intro-done` and an `apx:intro-done` event fires (the hero and Lenis wait for it).
 */
export default function IntroScreen({ tagline }: { tagline?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const el = root.current;
    if (!el || html.classList.contains("no-intro")) { el?.remove(); return; }
    let killed = false;
    const finish = () => {
      if (killed) return;
      killed = true;
      html.classList.add("intro-done", "no-intro");
      window.dispatchEvent(new Event("apx:intro-done"));
      el.remove();
    };
    (async () => {
      try {
        const { gsap } = await import("gsap");
        if (killed) return;
        const q = (s: string) => el.querySelector(s) as HTMLElement;
        const count = { v: 0 };
        const cnt = q(".count b");
        const tl = gsap.timeline({ defaults: { ease: "power3.out" }, onComplete: finish });
        tl.to(count, { v: 100, duration: 2.3, ease: "power2.inOut", onUpdate: () => { cnt.textContent = String(Math.round(count.v)).padStart(3, "0"); } }, 0)
          .to(q(".bar i"), { scaleX: 1, duration: 2.3, ease: "power2.inOut" }, 0)
          .to(q(".gl img"), { clipPath: "inset(0 0% 0 0)", duration: 1.5, ease: "expo.inOut" }, 0.15)
          .from(q(".gl img"), { x: -18, y: 10, duration: 1.7, ease: "expo.out" }, 0.15)
          .add(() => q(".gl").classList.add("lit"), 0.6)
          .to(el.querySelectorAll(".wm .c"), { y: 0, duration: 1.1, stagger: 0.055, ease: "expo.out" }, 0.75)
          .to(el.querySelectorAll(".hol i"), { scaleX: 1, duration: 1, ease: "expo.inOut" }, 1.15)
          .to(q(".hol b"), { opacity: 1, letterSpacing: "0.62em", duration: 1.2, ease: "expo.out" }, 1.25)
          .to(q(".tag"), { opacity: 1, y: 0, duration: 0.9 }, 1.55)
          .to(q(".star"), { scale: 1, rotation: 0, duration: 0.9, ease: "back.out(2)" }, 1.7)
          .addLabel("out", 2.45)
          .to([q(".bot"), q(".bar")], { opacity: 0, duration: 0.35 }, "out-=.1")
          .to(q(".mid"), { y: () => -innerHeight * 0.08, opacity: 0, duration: 0.8, ease: "power3.in" }, "out")
          .to(q(".p"), { yPercent: -100, duration: 1.15, ease: "expo.inOut" }, "out+=.35")
          .fromTo(q(".p path"), { attr: { d: "M0 0 L100 0 L100 0 Q50 0 0 0 Z" } }, { attr: { d: "M0 0 L100 0 L100 0 Q50 100 0 0 Z" }, duration: 0.6, ease: "power2.in" }, "out+=.35")
          .to(q(".p path"), { attr: { d: "M0 0 L100 0 L100 0 Q50 0 0 0 Z" }, duration: 0.55, ease: "power2.out" }, "out+=.95")
          .add(() => html.classList.add("intro-done"), "out+=.85"); // hero starts rising under the lifting curtain
        q(".skip").addEventListener("click", () => { tl.progress(1); finish(); });
        el.addEventListener("pointerdown", (e) => { if (!(e.target as HTMLElement).closest(".skip")) tl.timeScale(2.6); });
      } catch {
        finish();
      }
    })();
    return () => { killed = true; };
  }, []);

  return (
    <div id="apx-intro" ref={root} aria-hidden="true">
      <div className="p">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0 L100 0 L100 0 Q50 0 0 0 Z" /></svg>
      </div>
      <div className="in">
        <div className="mid">
          <div className="gl"><img src="/brand/globe.png" alt="" width={776} height={397} /></div>
          <p className="wm">
            <span className="w">{[..."Apexora"].map((c, i) => <span key={i} className="c">{c}</span>)}</span>
          </p>
          <div className="hol"><i /><b>HOLIDAYS</b><i /></div>
          <p className="tag">{tagline || "Aspire to create memorable experience."}</p>
          <svg className="star" viewBox="0 0 20 20"><path d="M10 0C10.8 6 14 9.2 20 10 14 10.8 10.8 14 10 20 9.2 14 6 10.8 0 10 6 9.2 9.2 6 10 0Z" /></svg>
        </div>
        <div className="bot">
          <button className="skip" type="button">Skip intro</button>
          <div className="count">Loading <b>000</b></div>
        </div>
      </div>
      <div className="bar"><i /></div>
    </div>
  );
}
