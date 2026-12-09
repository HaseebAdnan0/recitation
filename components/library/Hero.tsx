"use client";

import Link from "next/link";
import { LogoMark } from "@/components/layout/Logo";
import { buttonClass } from "@/components/ui/Button";

/** Library hero: what the product makes, and the two ways to start. */
export function Hero() {
  return (
    <header className="flex flex-col items-center text-center">
      <LogoMark className="mb-6 h-16 w-16" />
      <h1 className="max-w-2xl text-balance font-display text-5xl leading-[1.05] tracking-tight text-fg sm:text-6xl">
        Make Quran recitation videos
      </h1>
      <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-muted">
        Choose a surah and reciter, or upload your own audio. AyahTV shows the Arabic and
        translation in time with the recitation, then exports a video ready to post.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <a href="#make-video" className={buttonClass({ variant: "gold", size: "lg" })}>
          Make a video
        </a>
        <Link href="/clips" className={buttonClass({ variant: "secondary", size: "lg" })}>
          Make short clips
        </Link>
      </div>
      <p className="mt-4 max-w-md text-pretty text-sm text-faint">
        Short clips: upload a long recitation and AyahTV finds complete passages for reels and shorts.
      </p>
    </header>
  );
}
