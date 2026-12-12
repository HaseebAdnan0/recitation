import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { AccountPlan } from "@/components/billing/AccountPlan";
import { TeamSection } from "@/components/team/TeamSection";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
};

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-10 sm:px-8">
      <SignInGate title="Account" body="Sign in to see your plan and the minutes you have left.">
        <h1 className="font-display text-3xl text-fg">Account</h1>
        <div className="mt-8 space-y-4">
          <AccountPlan />
          <TeamSection />
        </div>
      </SignInGate>
    </main>
  );
}
