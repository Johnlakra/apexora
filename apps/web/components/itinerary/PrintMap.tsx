"use client";
import ItineraryMap from "@/components/map/ItineraryMap";
import type { Stop } from "@/lib/types";
export default function PrintMap({ stops }: { stops: Stop[] }) {
  return <ItineraryMap stops={stops} isStatic className="rounded-[14px]" />;
}
