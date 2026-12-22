"use client";
import { paiseToRupees, rupeesToPaise } from "@apexora/shared";
import { Input } from "@/components/ui";

/** The package being edited (the API's PackageIn/PackageOut shape, kept loose while editing). */
export type Pkg = Record<string, any>;
/** Every tab gets the package and a patcher that merges changes and marks the editor dirty. */
export type TabProps = { p: Pkg; set: (patch: Pkg) => void };

export const lines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);
export const slugKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** Money input: shows rupees, reports paise (null when emptied). */
export const Rs = ({ value, onChange, placeholder }: { value?: number | null; onChange: (p: number | null) => void; placeholder?: string }) => (
  <Input type="number" min={0} step="1" placeholder={placeholder ?? "₹"} value={value == null ? "" : paiseToRupees(value)}
    onChange={(e) => onChange(e.target.value === "" ? null : rupeesToPaise(Number(e.target.value)))} />
);
