import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReciterHeader } from "@/components/recordings/ReciterHeader";
import { RecordingsBrowser } from "@/components/recordings/RecordingsBrowser";
import { isReciter } from "@/lib/recordings/reciters";
import { RECORDING_RECITERS } from "@/lib/recordings/types";
import { PageSpinner } from "@/components/ui/Modal";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const name = RECORDING_RECITERS[(await params).id];
  if (!name) return {};
  return { title: name, description: `Listen to recordings of ${name}, and open a recitation in the Studio.` };
}

export default async function ReciterPage({ params }: Props) {
  const { id } = await params;
  if (!isReciter(id)) notFound();

  return (
    <main className="mx-auto w-full max-w-[90rem] px-5 pb-24 pt-10 sm:px-8">
      <Link href="/recordings/reciters" className="text-sm text-muted hover:text-fg">
        All reciters
      </Link>
      <ReciterHeader id={id} />
      <div className="mt-8">
        <Suspense fallback={<PageSpinner />}>
          <RecordingsBrowser key={id} reciter={id} />
        </Suspense>
      </div>
    </main>
  );
}
