import { Suspense } from "react";
import { AboutSite } from "@/components/library/AboutSite";
import { Hero } from "@/components/library/Hero";
import { ImportRecitationCard } from "@/components/import/ImportRecitationCard";
import { RecordingsBrowser } from "@/components/recordings/RecordingsBrowser";
import { TodayStrip } from "@/components/today/TodayStrip";
import { PageSpinner } from "@/components/ui/Modal";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 pb-24 pt-16 sm:px-8 sm:pt-24">
      <Hero />

      <div id="make-video" className="mt-16 scroll-mt-20 space-y-12">
        <ImportRecitationCard />

        <section id="library" aria-labelledby="library-heading" className="scroll-mt-24">
          <h2 id="library-heading" className="font-display text-3xl text-fg">
            Library
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Choose a surah to make a video from, or listen to clips, Salah, Taraweeh nights and complete Quran
            recordings.
          </p>
          <div className="mt-6 space-y-6">
            <TodayStrip />
            <Suspense fallback={<PageSpinner />}>
              <RecordingsBrowser />
            </Suspense>
          </div>
        </section>
      </div>

      <AboutSite />
    </main>
  );
}
