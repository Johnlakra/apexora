"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useSubmitLock } from "@/lib/useSubmitLock";
import { Spinner } from "@/components/ui/SubmitButton";

type Dest = { slug: string; name: string };
type Group = { name: string; destinations: Dest[] };

/** Hero search pill: Where to · When · Who → destination page (or Plan my trip when "Anywhere"). */
export default function HeroSearch({ groups }: { groups: Group[] }) {
  const router = useRouter();
  const [dest, setDest] = useState("");
  const [month, setMonth] = useState("");
  const [who, setWho] = useState("2 adults");
  const lock = useSubmitLock();
  const months = useMemo(() => {
    const out: { v: string; l: string }[] = [];
    const d = new Date(); d.setDate(1);
    for (let i = 0; i < 15; i++) {
      out.push({ v: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
                 l: d.toLocaleDateString("en-IN", { month: "long", year: "numeric" }) });
      d.setMonth(d.getMonth() + 1);
    }
    return out;
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = new URLSearchParams();
    if (month) q.set("month", month);
    if (who) q.set("travellers", who);
    const qs = q.toString() ? `?${q}` : "";
    // Navigation, not a POST — the lock just stops repeat clicks and shows that something is happening.
    void lock.run(async () => { router.push(dest ? `/destinations/${dest}${qs}` : `/plan-my-trip${qs}`); });
  }

  return (
    <form onSubmit={submit} aria-label="Find a package" className="apx-search">
      <label>Where to
        <select value={dest} onChange={(e) => setDest(e.target.value)}>
          <option value="">Anywhere</option>
          {groups.map((g) => (
            <optgroup key={g.name} label={g.name}>
              {g.destinations.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label>When
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          <option value="">Any month</option>
          {months.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
        </select>
      </label>
      <label>Who
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option>2 adults</option><option>1 adult</option><option>Family of 4</option><option>Group of 6 or more</option>
        </select>
      </label>
      <button className="btn btn-dark disabled:opacity-80" type="submit" disabled={lock.isLocked} aria-busy={lock.isLocked}>
        {lock.isLocked && <Spinner />}{lock.isLocked ? "Finding…" : "Find packages"}
      </button>
    </form>
  );
}
