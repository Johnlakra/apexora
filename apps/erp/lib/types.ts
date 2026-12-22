/** Generated API types (packages/shared/src/api-types.ts, `npm run gen:types`). Type-only import — nothing is bundled. */
import type { components } from "../../../packages/shared/src/api-types";

type S = components["schemas"];
export type MediaOut = S["MediaOut"];
export type MediaUploadError = S["MediaUploadError"];
export type DepartureRow = S["DepartureRow"];
export type DeparturePatch = S["DeparturePatch"];
export type SupplierIn = S["SupplierIn"];
export type SupplierOut = S["SupplierOut"];
export type SupplierQuoteIn = S["SupplierQuoteIn"];
export type SupplierQuoteOut = S["SupplierQuoteOut"];
export type SupplierQuotePatch = S["SupplierQuotePatch"];
export type TaskIn = S["TaskIn"];
export type TaskOut = S["TaskOut"];
export type TaskCounts = S["TaskCounts"];
export type TestimonialIn = S["TestimonialIn"];
export type TestimonialOut = S["TestimonialOut"];
export type CustomPackageOut = S["CustomPackageOut"];
export type PackageIn = S["PackageIn"];
export type Page<T> = { items: T[]; total: number; page: number; page_size: number };

export type SiteHealth = S["SiteHealth"];
export type PackageChoice = S["PackageChoice"];
export type PreviewTokenOut = S["PreviewTokenOut"];
