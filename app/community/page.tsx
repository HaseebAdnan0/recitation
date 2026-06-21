import type { Metadata } from "next";
import { CommunityBrowser } from "@/components/community/CommunityBrowser";

export const metadata: Metadata = {
  title: "Community recitations — Quran Studio",
  description:
    "Recitations shared by the community. Filter by reciter, upvote favourites, and open any one in the Studio.",
};

export default function CommunityPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Community recitations</h1>
        <p className="max-w-2xl text-sm text-muted">
          Recitations shared by the community. Filter by reciter, upvote the ones
          you love, and open any of them in the Studio to make a video.
        </p>
      </header>
      <div className="mt-8">
        <CommunityBrowser />
      </div>
    </main>
  );
}
