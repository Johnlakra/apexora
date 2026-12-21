"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Lenis smooth scroll + GSAP reveal for [data-reveal]. Skipped for reduced-motion users and on /print. */
export default function Motion() {
  const path = usePathname();
  useEffect(() => {
    if (path.startsWith("/print")) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lenis: any, raf = 0, cleanup = () => {};
    (async () => {
      const [{ default: Lenis }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import("lenis"), import("gsap"), import("gsap/ScrollTrigger"),
      ]);
      gsap.registerPlugin(ScrollTrigger);
      if (!reduce) {
        lenis = new Lenis({ lerp: 0.1 });
        lenis.on("scroll", ScrollTrigger.update);
        const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop); };
        raf = requestAnimationFrame(loop);
        (window as any).__lenis = lenis;
        // hold smooth-scroll while the first-visit intro covers the page
        if (!document.documentElement.classList.contains("intro-done")) {
          lenis.stop();
          window.addEventListener("apx:intro-done", () => lenis?.start(), { once: true });
        }
      }
      const ctx = gsap.context(() => {
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.to(el, { opacity: 1, y: 0, duration: reduce ? 0 : 1.1, ease: "power3.out",
            delay: Number(el.dataset.delay ?? 0), scrollTrigger: { trigger: el, start: "top 88%", once: true } });
        });
        gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
          gsap.fromTo(el, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: el.parentElement, scrub: true } });
        });
      });
      cleanup = () => ctx.revert();
    })();
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); cleanup(); };
  }, [path]);
  return null;
}
