import { getSurahs } from "@/lib/quran/api";
import { AboutSite } from "@/components/library/AboutSite";
import { Hero } from "@/components/library/Hero";
import { PopularPresets } from "@/components/library/PopularPresets";
import { SurahGrid } from "@/components/library/SurahGrid";
import { ImportRecitationCard } from "@/components/import/ImportRecitationCard";

export default function Home() {
  const surahs = getSurahs();

  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-16 sm:px-8 sm:pt-24">
      <Hero />

      <div id="make-video" className="mt-16 scroll-mt-20 space-y-12">
        <PopularPresets />
        <ImportRecitationCard />
        <SurahGrid surahs={surahs} />
      </div>

      <AboutSite />
    </main>
  );
}
