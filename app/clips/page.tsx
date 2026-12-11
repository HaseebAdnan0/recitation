import { Suspense } from "react";
import type { Metadata } from "next";
import { BRAND_NAME } from "@/lib/brand";
import { SignInGate } from "@/components/auth/SignInGate";
import { ClipFinder } from "@/components/clips/ClipFinder";
import { PageSpinner } from "@/components/ui/Modal";

export const metadata: Metadata = {
  title: "Clip finder",
  description:
    "Find complete passages in a long recitation. Each clip starts and ends at a proper stopping point and opens in the Studio.",
};

export default function ClipsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <h1 className="font-display text-3xl text-fg">Clip finder</h1>
        <p className="max-w-2xl text-sm text-muted">
          Make short recitation videos. Upload a long recitation or choose a reciter. {BRAND_NAME} matches the audio to the ayahs and finds
          complete passages, each a full thought from one proper stopping point to the next. Open any
          passage in the Studio to make a video.
        </p>
      </header>
      <div className="mt-8">
        <SignInGate title="Sign in to find clips" body="It's free, and your clips save to your account as you edit them.">
          <Suspense fallback={<PageSpinner />}>
            <ClipFinder />
          </Suspense>
        </SignInGate>
      </div>
    </main>
  );
}
