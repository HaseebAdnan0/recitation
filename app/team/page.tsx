import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { TeamSection } from "@/components/team/TeamSection";

export const metadata: Metadata = {
  title: "Team",
  robots: { index: false, follow: false },
};

export default function TeamPage() {
  return (
    <SignInGate title="Sign in to see your team" body="Use the email address your invitation was sent to.">
      <main className="mx-auto w-full max-w-xl space-y-6 px-5 pb-24 pt-10">
        <h1 className="font-display text-3xl text-fg">Team</h1>
        <TeamSection />
      </main>
    </SignInGate>
  );
}
