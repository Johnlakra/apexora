"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as MLMap, Marker } from "maplibre-gl";
import type { Stop } from "@/lib/types";

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const C = { night: "#000E25", navy: "#0A1F44", navy2: "#13305F", gold: "#C9A45C", gold2: "#E7CF9A", ivory: "#FBF7EE" };

/** Paint OpenFreeMap's positron style in Apexora midnight/gold. */
function brandStyle(map: MLMap) {
  for (const layer of map.getStyle().layers ?? []) {
    const id = layer.id;
    try {
      if (layer.type === "background") map.setPaintProperty(id, "background-color", C.navy2);
      else if (layer.type === "fill" && /water|ocean|sea/.test(id)) map.setPaintProperty(id, "fill-color", C.night);
      else if (layer.type === "fill" && /land|park|wood|grass|residential|landcover|landuse/.test(id)) map.setPaintProperty(id, "fill-color", C.navy), map.setPaintProperty(id, "fill-opacity", 0.6);
      else if (layer.type === "line" && /boundary|admin/.test(id)) map.setPaintProperty(id, "line-color", "rgba(231,207,154,.35)");
      else if (layer.type === "line" && /water|river/.test(id)) map.setPaintProperty(id, "line-color", C.night);
      else if (layer.type === "line") map.setPaintProperty(id, "line-color", "rgba(185,194,211,.12)");
      else if (layer.type === "symbol") {
        map.setPaintProperty(id, "text-color", /country|place-country/.test(id) ? C.gold2 : "rgba(251,247,238,.55)");
        map.setPaintProperty(id, "text-halo-color", C.night);
      }
    } catch { /* layer lacks property */ }
  }
}

type Props = { stops: Stop[]; activeStop?: number | null; isStatic?: boolean; className?: string; onSelect?: (order: number) => void };

export default function ItineraryMap({ stops, activeStop = null, isStatic = false, className = "", onSelect }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  // init
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ml = (await import("maplibre-gl")).default;
        await import("maplibre-gl/dist/maplibre-gl.css" as string);
        if (cancelled || !el.current) return;
        const m = new ml.Map({
          container: el.current, style: STYLE, attributionControl: { compact: true },
          interactive: !isStatic, fadeDuration: isStatic ? 0 : 300, center: [stops[0]?.lng ?? 78, stops[0]?.lat ?? 22], zoom: 3,
          canvasContextAttributes: { preserveDrawingBuffer: isStatic },
        } as any);
        if (!isStatic) m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.scrollZoom.disable();
        map.current = m;
        // If tiles/style can't load (offline, blocked network) fall back to the SVG route.
        const timer = setTimeout(() => { if (!m.loaded()) { setFailed(true); if (isStatic) (window as any).__PRINT_READY__ = true; } }, isStatic ? 9000 : 12000);
        m.on("load", () => { clearTimeout(timer); brandStyle(m); setReady(true); });
        m.on("error", (e) => console.warn("map", e?.error?.message));
      } catch (e) {
        console.warn("WebGL map unavailable", e);
        setFailed(true);
        if (isStatic) (window as any).__PRINT_READY__ = true;
      }
    })();
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // route + markers (re-run when stops change, e.g. optional stop toggled)
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    (async () => {
      const ml = (await import("maplibre-gl")).default;
      markers.current.forEach((mk) => mk.remove());
      markers.current = [];
      const coords = stops.map((s) => [s.lng, s.lat] as [number, number]);
      const line = { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: arc(coords) } } as any;
      if (m.getSource("route")) (m.getSource("route") as any).setData(line);
      else {
        m.addSource("route", { type: "geojson", data: line, lineMetrics: true });
        m.addLayer({ id: "route-glow", type: "line", source: "route", paint: { "line-color": C.gold, "line-width": 10, "line-opacity": 0.18, "line-blur": 6 } });
        m.addLayer({ id: "route", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": C.gold2, "line-width": 2.6, "line-dasharray": [1, 1.6] } });
      }
      let n = 0;
      stops.forEach((s, i) => {
        const node = document.createElement("button");
        node.type = "button";
        node.className = `apx-marker${s.optional ? " is-optional" : ""}`;
        node.setAttribute("aria-label", `${s.city}${s.nights ? `, ${s.nights} nights` : ""}`);
        const label = s.optional ? "+" : String(++n);
        const tag = i === 0 ? "Start · " : i === stops.length - 1 && stops.length > 1 ? "End · " : "";
        node.innerHTML = `${label}<small>${tag}${s.city}${s.nights ? ` · ${s.nights}N` : ""}</small>`;
        node.onclick = () => onSelect?.(s.order);
        markers.current.push(new ml.Marker({ element: node }).setLngLat([s.lng, s.lat]).addTo(m));
      });
      if (coords.length) {
        const b = new ml.LngLatBounds(coords[0], coords[0]);
        coords.forEach((c) => b.extend(c));
        m.fitBounds(b, { padding: isStatic ? 70 : { top: 70, bottom: 70, left: 60, right: 60 }, maxZoom: 9, duration: isStatic ? 0 : 1200 });
      }
      if (isStatic) m.once("idle", () => {
        // Freeze the WebGL canvas into an <img> so browser printing never captures a blank canvas.
        try {
          const canvas = m.getCanvas();
          const snap = document.createElement("img");
          snap.src = canvas.toDataURL("image/png");
          snap.alt = "";
          snap.className = "apx-map-snapshot";
          canvas.after(snap); // directly above the canvas, below the numbered markers
        } catch (e) { console.warn("map snapshot", e); }
        (window as any).__PRINT_READY__ = true;
      });
    })();
  }, [stops, ready, isStatic, onSelect]);

  // fly to the active day's stop
  useEffect(() => {
    const m = map.current;
    if (!m || !ready || activeStop == null || isStatic) return;
    const s = stops.find((x) => x.order === activeStop);
    markers.current.forEach((mk, i) => mk.getElement().classList.toggle("is-active", stops[i]?.order === activeStop));
    if (s) m.flyTo({ center: [s.lng, s.lat], zoom: Math.max(m.getZoom(), 6.5), speed: 0.8, curve: 1.4, essential: true });
  }, [activeStop, ready, stops, isStatic]);

  if (failed) return <StaticRoute stops={stops} className={className} />;
  return <div ref={el} className={`relative h-full w-full overflow-hidden ${className}`} role="region" aria-label="Map of your route" />;
}

/** Gentle great-circle-ish arc between consecutive stops for a nicer line. */
function arc(coords: [number, number][]) {
  if (coords.length < 2) return coords;
  const out: [number, number][] = [];
  for (let i = 0; i < coords.length - 1; i++) {
    const [x1, y1] = coords[i], [x2, y2] = coords[i + 1];
    const dx = x2 - x1, dy = y2 - y1, bend = Math.min(Math.hypot(dx, dy) * 0.12, 3);
    const mx = (x1 + x2) / 2 - dy * bend / Math.max(Math.hypot(dx, dy), 1e-6), my = (y1 + y2) / 2 + dx * bend / Math.max(Math.hypot(dx, dy), 1e-6);
    for (let t = 0; t <= 1; t += 0.05) {
      out.push([(1 - t) ** 2 * x1 + 2 * (1 - t) * t * mx + t * t * x2, (1 - t) ** 2 * y1 + 2 * (1 - t) * t * my + t * t * y2]);
    }
  }
  return out;
}

/** SVG fallback when WebGL is unavailable. */
function StaticRoute({ stops, className }: { stops: Stop[]; className: string }) {
  if (!stops.length) return null;
  const xs = stops.map((s) => s.lng), ys = stops.map((s) => s.lat);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = 600, H = 400, pad = 50;
  const px = (lng: number) => pad + ((lng - minX) / (maxX - minX || 1)) * (W - pad * 2);
  const py = (lat: number) => H - pad - ((lat - minY) / (maxY - minY || 1)) * (H - pad * 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={`h-full w-full bg-navy ${className}`} role="img" aria-label="Route map">
      <polyline points={stops.map((s) => `${px(s.lng)},${py(s.lat)}`).join(" ")} fill="none" stroke={C.gold2} strokeWidth="2" strokeDasharray="4 6" />
      {stops.map((s, i) => (
        <g key={i} transform={`translate(${px(s.lng)},${py(s.lat)})`}>
          <circle r="13" fill={C.gold} stroke={C.gold2} strokeWidth="2" />
          <text textAnchor="middle" dy="4" fontSize="12" fontWeight="700" fill={C.night}>{i + 1}</text>
          <text textAnchor="middle" dy="30" fontSize="12" fill={C.ivory}>{s.city}{s.nights ? ` ${s.nights}N` : ""}</text>
        </g>
      ))}
    </svg>
  );
}
