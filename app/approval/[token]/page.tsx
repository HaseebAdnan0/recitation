import type { Metadata } from "next";
import { ApprovalView } from "@/components/approval/ApprovalView";

export const metadata: Metadata = {
  title: "Approve videos",
  robots: { index: false, follow: false },
  // The address is the secret, so other sites must not learn it.
  referrer: "no-referrer",
};

export default async function ApprovalPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-8">
      <ApprovalView token={(await params).token} />
    </main>
  );
}
