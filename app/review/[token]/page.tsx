import type { Metadata } from "next";
import { ReviewView } from "@/components/review/ReviewView";

export const metadata: Metadata = {
  title: "Review a video",
  robots: { index: false, follow: false },
  // The address is the secret, so other sites must not learn it.
  referrer: "no-referrer",
};

export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-24 pt-8">
      <ReviewView token={(await params).token} />
    </main>
  );
}
