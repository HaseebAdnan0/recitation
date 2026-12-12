import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { BRAND_NAME, BRAND_SITE } from "@/lib/brand";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { TeamInvitationNotice } from "@/components/team/TeamInvitationNotice";

// UI sans via next/font. Arabic + display fonts are loaded by a Google Fonts
// <link> below under their real family names ("Amiri", "Cinzel", "Cormorant
// Garamond") so the <canvas> renderer can reference them directly.
const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

// Absolute base for OG/Twitter URLs. Set NEXT_PUBLIC_SITE_URL to the deployed
// origin (e.g. https://ayahtv.com); falls back to localhost for dev.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Anywhere but the live site, such as staging, stays out of search results. */
const isLiveSite = siteUrl === `https://${BRAND_SITE}`;

const title = `${BRAND_NAME}: Make Quran recitation videos`;
const description =
  "Choose a surah and reciter, or upload your own recitation, and make a video with the Arabic text and translation of each ayah. Find short clips in long recitations.";

export const metadata: Metadata = {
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geist.variable} h-full antialiased`}>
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
        <SessionProvider>
          <SiteHeader />
          <TeamInvitationNotice />
          {children}
          <SiteFooter />
        </SessionProvider>
      </body>
    </html>
  );
}
