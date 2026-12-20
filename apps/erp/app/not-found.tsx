import Link from "next/link";
export default function NotFound() {
  return <div className="grid min-h-screen place-items-center text-center"><div><h1 className="text-[48px] text-navy">Page not found</h1><Link className="mt-4 inline-block font-bold text-gold underline" href="/">Back to dashboard</Link></div></div>;
}
