"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "@/lib/brand";

const LINKS = [
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of service" },
];

/** Bottom links. Left out of the Studio, which fills the screen. */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/studio")) return null;
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-6 text-sm text-muted sm:px-8">
        <span>{BRAND_NAME}</span>
        <nav aria-label="Legal" className="flex gap-5">
          {LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="hover:text-fg">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
