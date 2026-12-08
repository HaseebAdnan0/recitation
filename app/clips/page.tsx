import type { Metadata } from "next";
import { ClipFinder } from "@/components/clips/ClipFinder";

export const metadata: Metadata = {
  title: "Clip finder — Quran Studio",
  description:
    "Upload a long recitation and get its most moving passages as ready-to-edit clips that start and end at sound stopping points.",
};

export default function ClipsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Clip finder</h1>
        <p className="max-w-2xl text-sm text-muted">
          Upload a long recitation, or choose a reciter. We match it to the ayahs, listen for rising
          intensity, wide melody, long sustained notes and unbroken flow, and suggest the strongest
          passages as clips you can open straight in the Studio.
        </p>
      </header>
      <div className="mt-8">
        <ClipFinder />
      </div>
    </main>
  );
}
