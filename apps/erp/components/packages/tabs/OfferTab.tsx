"use client";
import { BrochureCard, OfferCard } from "../OfferBrochureCards";
import type { TabProps } from "./shared";

type Props = TabProps & { dirty: boolean };

export default function OfferTab({ p, set, dirty }: Props) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <OfferCard p={p} set={set} dirty={dirty} />
      <BrochureCard p={p} set={set} dirty={dirty} />
    </div>
  );
}
