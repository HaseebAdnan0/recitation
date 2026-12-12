import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { OwnReviews } from "@/components/review/OwnReviews";

export const metadata: Metadata = {
  title: "Review links",
  robots: { index: false, follow: false },
};

export default function ReviewsPage() {
  return (
    <SignInGate title="Sign in to see your review links" body="Comments on the videos you shared show up here.">
      <main className="mx-auto w-full max-w-2xl space-y-6 px-5 pb-24 pt-10">
        <h1 className="font-display text-3xl text-fg">Review links</h1>
        <OwnReviews />
      </main>
    </SignInGate>
  );
}
