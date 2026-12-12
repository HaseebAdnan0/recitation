import type { Metadata } from "next";
import { Geist, Noto_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { TranslatorProvider } from "@/components/i18n/TranslatorProvider";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { TeamInvitationNotice } from "@/components/team/TeamInvitationNotice";
import { BRAND_NAME, BRAND_SITE } from "@/lib/brand";
import { DICTIONARIES } from "@/lib/i18n/dictionaries";
import { LOCALES } from "@/lib/i18n/locales";
import { getLocale, getTranslator } from "@/lib/i18n/server";

// UI sans via next/font. Arabic + display fonts are loaded by a Google Fonts
// <link> below under their real family names ("Amiri", "Cinzel", "Cormorant
// Garamond") so the <canvas> renderer can reference them directly.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

// Arabic and Urdu interface text. Not preloaded, so only pages that show it fetch it.
const notoSansArabic = Noto_Sans_Arabic({
  variable: "--font-interface-arabic",
  subsets: ["arabic"],
  preload: false,
  adjustFontFallback: false,
});

// Absolute base for OG/Twitter URLs. Set NEXT_PUBLIC_SITE_URL to the deployed
// origin (e.g. https://ayahtv.com); falls back to localhost for dev.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Anywhere but the live site, such as staging, stays out of search results. */
const isLiveSite = siteUrl === `https://${BRAND_SITE}`;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  const title = t("meta.title");
  const description = t("meta.description");
  return {
    metadataBase: new URL(siteUrl),
    title: { default: title, template: `%s | ${BRAND_NAME}` },
    description,
    robots: isLiveSite ? undefined : { index: false, follow: false },
    openGraph: {
      title,
      description,
      type: "website",
      siteName: BRAND_NAME,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  return (
    <html
      lang={locale}
      dir={LOCALES[locale].dir}
      className={`${geist.variable} ${notoSansArabic.variable} h-full antialiased`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/*
          Loaded as a raw Google Fonts <link> (not next/font) so the <canvas>
          renderer can reference the real family names "Amiri" / "Cinzel" /
          "Cormorant Garamond" directly. next/font hashes class names, which the
          canvas cannot use, so the lint rule is intentionally suppressed here.
        */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Cinzel:wght@400;500;600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <TranslatorProvider locale={locale} dictionary={DICTIONARIES[locale]}>
          <SessionProvider>
            <SiteHeader />
            <TeamInvitationNotice />
            {children}
            <SiteFooter />
          </SessionProvider>
        </TranslatorProvider>
      </body>
    </html>
  );
}
