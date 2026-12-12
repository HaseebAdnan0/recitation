import { Suspense } from "react";
import { AboutSite } from "@/components/library/AboutSite";
import { Hero } from "@/components/library/Hero";
import { LibraryBrowser } from "@/components/library/LibraryBrowser";
import { ImportRecitationCard } from "@/components/import/ImportRecitationCard";
import { TodayStrip } from "@/components/today/TodayStrip";
import { PageSpinner } from "@/components/ui/Modal";
import { getTranslator } from "@/lib/i18n/server";

export default async function Home() {
  const t = await getTranslator();
  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 pb-24 pt-16 sm:px-8 sm:pt-24">
      <Hero />

      <div id="make-video" className="mt-16 scroll-mt-20 space-y-12">
        <ImportRecitationCard />

        <section id="library" aria-labelledby="library-heading" className="scroll-mt-24">
          <h2 id="library-heading" className="font-display text-3xl text-fg">
            {t("library.title")}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            {t("library.body")}
          </p>
          <div className="mt-6 space-y-6">
            <TodayStrip />
            <Suspense fallback={<PageSpinner />}>
              <LibraryBrowser />
            </Suspense>
          </div>
        </section>
      </div>

      <AboutSite />
    </main>
  );
}
