import type { Metadata } from "next";
import { RecordingsBrowser } from "@/components/recordings/RecordingsBrowser";

export const metadata: Metadata = {
  title: "Recordings",
  description:
    "Listen to clips, Taraweeh nights, daily prayers and complete Quran recordings from reciters and the imams of Makkah and Madinah, and open a recitation in the Studio.",
};

export default function RecordingsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Recordings</h1>
        <p className="max-w-2xl text-sm text-muted">
          Clips, Salah, Taraweeh nights and complete Quran recordings from reciters around
          the world, year by year. Listen here, or open a recitation in the Studio to make a
          video. Audio from{" "}
          <a href="https://yaldosry.com" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            yaldosry.com
          </a>
          ,{" "}
          <a href="https://mp3quran.net" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            mp3quran.net
          </a>{" "}
          and{" "}
          <a href="https://archive.org" target="_blank" rel="noreferrer" className="underline hover:text-fg">
            archive.org
          </a>
          .
        </p>
      </header>
      <div className="mt-8">
        <RecordingsBrowser />
      </div>
    </main>
  );
}
