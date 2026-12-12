"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageDropdown } from "@/components/i18n/LanguageDropdown";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { MAKER_LINKS, MAKER_NAME } from "@/lib/brand";
import type { MessageKey } from "@/lib/i18n/dictionaries/en";

const [MAKER_SITE] = MAKER_LINKS;

const LINKS: { href: string; label: MessageKey }[] = [
  { href: "/pricing", label: "footer.pricing" },
  { href: "/about", label: "footer.about" },
  { href: "/privacy-policy", label: "footer.privacy" },
  { href: "/terms", label: "footer.terms" },
  { href: "/refunds", label: "footer.refunds" },
];

/** Bottom links and credits. Left out of the Studio, which fills the screen. */
export function SiteFooter() {
  const t = useTranslator();
  const pathname = usePathname();
  if (pathname.startsWith("/studio")) return null;
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted sm:px-8">
        <span>
          {t.rich("footer.madeBy", {
            maker: (
              <a href={MAKER_SITE.href} target="_blank" rel="noreferrer" className="underline hover:text-fg">
                <bdi>{MAKER_NAME}</bdi>
              </a>
            ),
          })}
        </span>
        <nav aria-label={t("footer.site")} className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="hover:text-fg">
              {t(label)}
            </Link>
          ))}
        </nav>
        <LanguageDropdown side="top" className="w-44" />
      </div>
    </footer>
  );
}
