import { Suspense } from "react";
import type { Metadata } from "next";
import { CommunityBrowser } from "@/components/community/CommunityBrowser";
import { PageSpinner } from "@/components/ui/Modal";

export const metadata: Metadata = {
  title: "Community recitations",
  description:
    "Recitations shared by the community. Filter by reciter, upvote favourites and open any recitation in the Studio.",
};

export default function CommunityPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Community recitations</h1>
        <p className="max-w-2xl text-sm text-muted">
          Recitations shared by the community. Filter by reciter, upvote your
          favourites and open any recitation in the Studio to make a video.
        </p>
      </header>
      <div className="mt-8">
        <Suspense fallback={<PageSpinner />}>
          <CommunityBrowser />
        </Suspense>
      </div>
    </main>
  );
}
