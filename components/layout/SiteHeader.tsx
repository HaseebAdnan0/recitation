"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthControl } from "@/components/auth/AuthControl";
import { HeaderPlan } from "@/components/billing/HeaderPlan";
import { ImportRecitationButton } from "@/components/import/ImportRecitationButton";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Logo } from "@/components/layout/Logo";
import type { MessageKey } from "@/lib/i18n/dictionaries/en";
import { cn } from "@/lib/utils";

const NAV: { href: string; label: MessageKey }[] = [
  { href: "/", label: "nav.library" },
  { href: "/studio", label: "nav.studio" },
  { href: "/clips", label: "nav.clips" },
  { href: "/videos", label: "nav.videos" },
];

/** Pages reached from the library. */
const LIBRARY_PATHS = ["/recordings", "/surah"];

function isActive(href: string, pathname: string): boolean {
  if (href !== "/") return pathname.startsWith(href);
  return pathname === "/" || LIBRARY_PATHS.some((path) => pathname.startsWith(path));
}

/** Global top bar: brand, primary nav, and the account control. */
export function SiteHeader() {
  const t = useTranslator();
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 px-5 pt-2 sm:h-14 sm:flex-nowrap sm:px-8 sm:pt-0">
        <div className="contents sm:flex sm:items-center sm:gap-5">
          <Link href="/" className="flex">
            <Logo />
          </Link>
          <nav className="order-last -mx-2.5 flex w-full items-center overflow-x-auto py-1 sm:order-none sm:mx-0 sm:w-auto sm:gap-1 sm:py-0">
            {NAV.map((item) => {
              const active = isActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-2 py-1.5 text-sm sm:px-2.5 transition-colors",
                    active ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {t(item.label)}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ImportRecitationButton />
          <HeaderPlan />
          <AuthControl />
        </div>
      </div>
    </header>
  );
}
