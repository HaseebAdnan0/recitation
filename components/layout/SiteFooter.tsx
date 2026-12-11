"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "@/lib/brand";

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/privacy-policy", label: "Privacy policy" },
  { href: "/terms", label: "Terms of service" },
];

const RECORDING_SOURCES = ["yaldosry.com", "mp3quran.net", "archive.org"];

/** Bottom links and credits. Left out of the Studio, which fills the screen. */
export function SiteFooter() {
  const pathname = usePathname();
  if (pathname.startsWith("/studio")) return null;
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted sm:px-8">
        <span>{BRAND_NAME}</span>
        <span>
          Recordings from{" "}
          {RECORDING_SOURCES.map((site, i) => (
            <Fragment key={site}>
              {i > 0 && ", "}
              <a href={`https://${site}`} target="_blank" rel="noreferrer" className="underline hover:text-fg">
                {site}
              </a>
            </Fragment>
          ))}
        </span>
        <nav aria-label="Site" className="flex gap-5">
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
