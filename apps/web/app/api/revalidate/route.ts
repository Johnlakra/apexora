import { createHash, timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

// Tag names are short slugs like "package:grand-europe"; anything else is ignored.
const TAG_RX = /^[a-z0-9:_-]{1,120}$/i;
const MAX_TAGS = 50;

/** Constant-time comparison; hashing first makes both sides the same length, so length isn't leaked either. */
function secretMatches(given: string | null, expected: string): boolean {
  const a = createHash("sha256").update(given ?? "").digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) && given !== null;
}

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || !secretMatches(req.headers.get("x-revalidate-secret"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { tags } = (await req.json().catch(() => ({ tags: [] }))) as { tags?: unknown };
  const list = (Array.isArray(tags) ? tags : []).filter((t): t is string => typeof t === "string" && TAG_RX.test(t)).slice(0, MAX_TAGS);
  // `{ expire: 0 }` expires the entry immediately, so the very next request renders fresh content.
  // (`"max"` is stale-while-revalidate: the first reload after an ERP publish still served the old page.)
  for (const t of list) revalidateTag(t, { expire: 0 });
  return NextResponse.json({ ok: true, revalidated: list });
}
