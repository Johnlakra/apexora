import { BarChart3, Users2, Inbox, Contact, Package, MapPin, Mountain, Hotel, ScrollText, Globe, Image, Settings, Shield, UserCog, History, MessageSquareQuote, HelpCircle, Megaphone, CalendarDays, Handshake, Bell } from "lucide-react";

export type NavItem = { href: string; label: string; module: string; icon: any };
/** `collapsed`: closed until opened (remembered per browser). */
export const NAV: { group: string; collapsed?: boolean; items: NavItem[] }[] = [
  { group: "Overview", items: [
    { href: "/", label: "Dashboard", module: "dashboard", icon: BarChart3 },
  ] },
  { group: "CRM", items: [
    { href: "/leads", label: "Leads & enquiries", module: "leads", icon: Inbox },
    { href: "/customers", label: "Customers", module: "customers", icon: Contact },
    { href: "/reminders", label: "Reminders", module: "tasks", icon: Bell },
    { href: "/suppliers", label: "Suppliers", module: "suppliers", icon: Handshake },
  ] },
  { group: "Packages", items: [
    { href: "/packages", label: "Packages", module: "packages", icon: Package },
    { href: "/departures", label: "Fixed departures", module: "packages", icon: CalendarDays },
  ] },
  { group: "Website", items: [
    { href: "/website", label: "Pages & sections", module: "site_content", icon: Globe },
    { href: "/testimonials", label: "Testimonials", module: "site_content", icon: MessageSquareQuote },
    { href: "/banners", label: "Banners", module: "site_content", icon: Megaphone },
    { href: "/faqs", label: "FAQs", module: "site_content", icon: HelpCircle },
    { href: "/media", label: "Media library", module: "media", icon: Image },
  ] },
  { group: "Library", collapsed: true, items: [
    { href: "/destinations", label: "Destinations", module: "destinations", icon: MapPin },
    { href: "/hotels", label: "Hotels", module: "hotels", icon: Hotel },
    { href: "/activities", label: "Activities", module: "activities", icon: Mountain },
    { href: "/policies", label: "Policies & T&C", module: "policies", icon: ScrollText },
  ] },
  { group: "Admin", collapsed: true, items: [
    { href: "/settings", label: "Settings", module: "settings", icon: Settings },
    { href: "/users", label: "Users", module: "users", icon: UserCog },
    { href: "/roles", label: "Roles & permissions", module: "roles", icon: Shield },
    { href: "/audit", label: "Audit log", module: "audit_log", icon: History },
  ] },
];
export { Users2 };
