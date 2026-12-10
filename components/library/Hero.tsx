"use client";

import { useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/layout/Logo";
import { buttonClass } from "@/components/ui/Button";
import { LEGAL_LINK_CLASS } from "@/components/legal/LegalPage";
import { BRAND_NAME } from "@/lib/brand";
import { GuidedTour, HelpTourButton, type TourStep } from "@/components/tour/GuidedTour";

const HOME_TOUR_KEY = "ayahtv-home-tour-v1";
const HOME_TOUR_STEPS: TourStep[] = [
  {
    target: "home-reciter",
    title: "1. Pick a reciter or Haramain year",
    body: "Choose a reciter from the library, or pick Makkah or Madinah Taraweeh by Hijri year.",
  },
  {
    target: "home-import",
    title: "2. Or upload your own audio",
    body: "Drop any recitation file and AyahTV automatically finds every surah, ayah, and repeat.",
  },
  {
    target: "home-surahs",
    title: "3. Choose any surah",
    body: "Pick a surah, select the ayahs you want, and open the Studio to customize and export your video.",
  },
  {
    target: "home-clips-cta",
    title: "4. Make short clips fast",
    body: "Have a long recitation? Make short clips finds complete passages for reels and shorts, and keeps the full recording editable in Studio.",
  },
];

/** Library hero: what the product makes, and the two ways to start. */
export function Hero() {
  const [tourOpen, setTourOpen] = useState(false);

  return (
    <header className="flex flex-col items-center text-center">
      <LogoMark className="mb-6 h-16 w-16" />
      <h1 className="max-w-2xl text-balance font-display text-5xl leading-[1.05] tracking-tight text-fg sm:text-6xl">
        Make Quran recitation videos with {BRAND_NAME}
      </h1>
      <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted">
        {BRAND_NAME} is a free website. Choose a surah and reciter, or upload your own audio, and get a
        video with the Arabic and translation in time with the recitation.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <a href="#make-video" className={buttonClass({ variant: "gold", size: "lg" })}>
          Make a video
        </a>
        <Link
          href="/clips"
          data-tour="home-clips-cta"
          className={buttonClass({ variant: "secondary", size: "lg" })}
        >
          Make short clips
        </Link>
        <HelpTourButton onClick={() => setTourOpen(true)} label="How it works" className="h-11 px-4 text-sm" />
      </div>
      <p className="mt-4 max-w-md text-pretty text-sm text-faint">
        Short clips: upload a long recitation and AyahTV finds complete passages for reels and shorts.
      </p>
      <p className="mt-3 text-sm text-faint">
        <Link href="/privacy-policy" className={LEGAL_LINK_CLASS}>
          Privacy policy
        </Link>{" "}
        and{" "}
        <Link href="/terms" className={LEGAL_LINK_CLASS}>
          Terms of service
        </Link>
      </p>

      <GuidedTour
        steps={HOME_TOUR_STEPS}
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        storageKey={HOME_TOUR_KEY}
        label="AyahTV quick tour"
      />
    </header>
  );
}
