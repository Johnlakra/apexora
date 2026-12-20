import EnquiryForm from "@/components/EnquiryForm";
export const metadata = { title: "Plan my trip", description: "Tell us where and when — get a personalised itinerary from Apexora." };
export default function PlanMyTrip() {
  return (
    <section className="bg-night pb-24 pt-40">
      <div className="wrap grid gap-12 lg:grid-cols-2 lg:items-start">
        <div className="text-ivory">
          <p className="eyebrow">Plan my trip</p>
          <h1 className="mt-4 text-[clamp(52px,7vw,100px)]">Tell us where. We&apos;ll handle the rest.</h1>
          <p className="mt-6 max-w-md text-[18px] text-ivory/80">Share a few details. An Apexora specialist will design your itinerary, with hotels, meals and prices — usually within a few hours.</p>
        </div>
        <div className="rounded-[26px] bg-ivory p-7 md:p-10"><EnquiryForm /></div>
      </div>
    </section>
  );
}
