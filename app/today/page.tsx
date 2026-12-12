import type { Metadata } from "next";
import Link from "next/link";
import { PrayerDays } from "@/components/today/PrayerDays";
import { groupByDay } from "@/lib/recordings/haramain/prayer";
import { latestPrayers } from "@/lib/recordings/haramain/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Latest from the Haram",
  description: "The latest prayers from Makkah and Madinah, ready to listen to or make into a video.",
};

export default async function TodayPage() {
  const days = groupByDay(await latestPrayers());

  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-28 pt-10 sm:px-8">
      <Link href="/#library" className="text-sm text-muted hover:text-fg">
        Library
      </Link>
      <h1 className="mt-2 font-display text-3xl text-fg">Latest from the Haram</h1>
      {days.length > 0 ? (
        <PrayerDays days={days} />
      ) : (
        <p className="mt-8 text-sm text-muted">The latest prayers did not load. Try again in a few minutes.</p>
      )}
    </main>
  );
}
