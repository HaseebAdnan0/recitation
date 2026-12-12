import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { VideosView } from "@/components/videos/VideosView";

export const metadata: Metadata = {
  title: "Videos",
  robots: { index: false, follow: false },
};

export default function VideosPage() {
  return (
    <SignInGate title="Sign in to see your videos" body="Plan videos and see how the posted ones do.">
      <VideosView />
    </SignInGate>
  );
}
