import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ReciterList } from "@/components/recordings/ReciterList";
import { PageSpinner } from "@/components/ui/Modal";

export const metadata: Metadata = {
  title: "Reciters",
  description: "Every reciter in the recordings library, with the most liked first.",
};

export default function RecitersPage() {
  return (
    <main className="mx-auto w-full max-w-7xl px-5 pb-24 pt-10 sm:px-8">
      <header className="space-y-2">
        <Link href="/#library" className="text-sm text-muted hover:text-fg">
          Library
        </Link>
        <h1 className="font-display text-3xl text-fg">Reciters</h1>
        <p className="max-w-2xl text-sm text-muted">
          The most liked are first. Like the reciters you enjoy to move them up.
        </p>
      </header>
      <div className="mt-8">
        <Suspense fallback={<PageSpinner />}>
          <ReciterList />
        </Suspense>
      </div>
    </main>
  );
}
