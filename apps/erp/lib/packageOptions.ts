"use client";
import { useQuery } from "@tanstack/react-query";
import { api, qs } from "@/lib/api";
import type { PackageChoice } from "@/lib/types";

export type PackageOptionFilter = { status?: "draft" | "published" | "archived"; visibility?: "public" | "private"; destination_id?: number };

/** GET /v1/packages/options — every package (up to 2000) as small rows, for dropdowns and the launch checklist. */
export const fetchPackageOptions = (f: PackageOptionFilter = {}) => api<PackageChoice[]>(`/v1/packages/options${qs(f)}`);

export function usePackageOptions(f: PackageOptionFilter = {}, enabled = true) {
  return useQuery({ queryKey: ["packages", "options", f], queryFn: () => fetchPackageOptions(f), enabled, staleTime: 60_000 });
}
