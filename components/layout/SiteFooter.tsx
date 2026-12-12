"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAKER_LINKS, MAKER_NAME } from "@/lib/brand";

const [MAKER_SITE] = MAKER_LINKS;

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of service" },
  { href: "/refunds", label: "Refund policy" },
];

/** Bottom links and credits. Left out of the Studio, which fills the screen. */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/studio")) return null;
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted sm:px-8">
        <span>
          Made by{" "}
          <a href={MAKER_SITE.href} target="_blank" rel="noreferrer" className="underline hover:text-fg">
            {MAKER_NAME}
          </a>
        </span>
        <nav aria-label="Site" className="flex flex-wrap gap-x-5 gap-y-2">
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
