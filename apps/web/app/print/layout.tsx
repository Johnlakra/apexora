export default function PrintLayout({ children }: { children: React.ReactNode }) {
  return <div className="print-only">{children}</div>;
}
