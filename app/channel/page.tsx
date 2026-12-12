import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { ChannelEditor } from "@/components/channel/ChannelEditor";

export const metadata: Metadata = {
  title: "Channel page",
  robots: { index: false, follow: false },
};

export default function ChannelEditorPage() {
  return (
    <SignInGate title="Sign in to edit your channel page" body="Your videos and links on one public page.">
      <main className="mx-auto w-full max-w-2xl space-y-6 px-5 pb-24 pt-10">
        <h1 className="font-display text-3xl text-fg">Channel page</h1>
        <ChannelEditor />
      </main>
    </SignInGate>
  );
}
