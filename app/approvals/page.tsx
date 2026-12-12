import type { Metadata } from "next";
import { OwnApprovals } from "@/components/approval/OwnApprovals";
import { SignInGate } from "@/components/auth/SignInGate";

export const metadata: Metadata = {
  title: "Client approvals",
  robots: { index: false, follow: false },
};

export default function ApprovalsPage() {
  return (
    <SignInGate title="Sign in to see your approval links" body="What clients decide shows up here.">
      <main className="mx-auto w-full max-w-3xl space-y-6 px-5 pb-24 pt-10">
        <h1 className="font-display text-3xl text-fg">Client approvals</h1>
        <OwnApprovals />
      </main>
    </SignInGate>
  );
}
