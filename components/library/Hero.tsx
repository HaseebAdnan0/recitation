"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { LogoMark } from "@/components/layout/Logo";
import { buttonClass } from "@/components/ui/Button";
import { BRAND_NAME } from "@/lib/brand";
import { GuidedTour, HelpTourButton } from "@/components/tour/GuidedTour";
import type { MessageKey } from "@/lib/i18n/dictionaries/en";

const HOME_TOUR_KEY = "ayahtv-home-tour-v1";
const HOME_TOUR_STEPS: { target: string; title: MessageKey; body: MessageKey }[] = [
  { target: "home-import", title: "homeTour.uploadTitle", body: "homeTour.uploadBody" },
  { target: "home-surahs", title: "homeTour.surahTitle", body: "homeTour.surahBody" },
  { target: "recordings-filters", title: "homeTour.findTitle", body: "homeTour.findBody" },
  { target: "recordings-list", title: "homeTour.listenTitle", body: "homeTour.listenBody" },
  { target: "home-clips-cta", title: "homeTour.clipsTitle", body: "homeTour.clipsBody" },
];

/** Library hero: what the product makes, and the two ways to start. */
export function Hero() {
  const t = useTranslator();
  const [tourOpen, setTourOpen] = useState(false);
  const tourSteps = useMemo(
    () => HOME_TOUR_STEPS.map(({ target, title, body }) => ({ target, title: t(title), body: t(body) })),
    [t],
  );

  return (
    <header className="flex flex-col items-center text-center">
      <LogoMark className="mb-6 h-16 w-16" />
      <h1 className="max-w-2xl text-balance font-display text-5xl leading-[1.05] tracking-tight text-fg sm:text-6xl">
        {t("hero.title", { brand: BRAND_NAME })}
      </h1>
      <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted">
        {t("hero.body", { brand: BRAND_NAME })}
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <a href="#make-video" className={buttonClass({ variant: "gold", size: "lg" })}>
          {t("hero.makeVideo")}
        </a>
        <Link
          href="/clips"
          data-tour="home-clips-cta"
          className={buttonClass({ variant: "secondary", size: "lg" })}
        >
          {t("hero.makeClips")}
        </Link>
        <HelpTourButton onClick={() => setTourOpen(true)} label={t("hero.howItWorks")} className="h-11 px-4 text-sm" />
      </div>
      <p className="mt-4 max-w-md text-pretty text-sm text-faint">
        {t("hero.clipsNote", { brand: BRAND_NAME })}
      </p>

      <GuidedTour
        steps={tourSteps}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={HOME_TOUR_KEY}
      />
    </header>
  );
}
