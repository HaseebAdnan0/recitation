import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { AutopilotPanel } from "@/components/autopilot/AutopilotPanel";

export const metadata: Metadata = {
  title: "Autopilot",
  robots: { index: false, follow: false },
};

export default function AutopilotPage() {
  return (
    <SignInGate title="Sign in to use Autopilot" body="Plan a month of videos and make them in one go.">
      <main className="mx-auto w-full max-w-2xl space-y-6 px-5 pb-24 pt-10">
        <h1 className="font-display text-3xl text-fg">Autopilot</h1>
        <AutopilotPanel />
      </main>
    </SignInGate>
  );
}
