import { BarChart3, Users2, Inbox, Contact, Package, MapPin, Mountain, Hotel, ScrollText, Globe, Image, Settings, Shield, UserCog, History, MessageSquareQuote, HelpCircle, Megaphone } from "lucide-react";

export type NavItem = { href: string; label: string; module: string; icon: any };
export const NAV: { group: string; items: NavItem[] }[] = [
  { group: "Overview", items: [{ href: "/", label: "Dashboard", module: "dashboard", icon: BarChart3 }] },
  { group: "CRM", items: [
    { href: "/leads", label: "Leads & enquiries", module: "leads", icon: Inbox },
    { href: "/customers", label: "Customers", module: "customers", icon: Contact },
  ] },
  { group: "Catalogue", items: [
    { href: "/packages", label: "Packages", module: "packages", icon: Package },
    { href: "/destinations", label: "Destinations", module: "destinations", icon: MapPin },
    { href: "/activities", label: "Activities", module: "activities", icon: Mountain },
    { href: "/hotels", label: "Hotels", module: "hotels", icon: Hotel },
    { href: "/policies", label: "Policies & T&C", module: "policies", icon: ScrollText },
  ] },
  { group: "Website", items: [
    { href: "/website", label: "Pages & sections", module: "site_content", icon: Globe },
    { href: "/testimonials", label: "Testimonials", module: "site_content", icon: MessageSquareQuote },
    { href: "/faqs", label: "FAQs", module: "site_content", icon: HelpCircle },
    { href: "/banners", label: "Banners & offers", module: "site_content", icon: Megaphone },
    { href: "/media", label: "Media library", module: "media", icon: Image },
  ] },
  { group: "Admin", items: [
    { href: "/settings", label: "Settings", module: "settings", icon: Settings },
    { href: "/users", label: "Users", module: "users", icon: UserCog },
    { href: "/roles", label: "Roles & permissions", module: "roles", icon: Shield },
    { href: "/audit", label: "Audit log", module: "audit_log", icon: History },
  ] },
];
export { Users2 };
