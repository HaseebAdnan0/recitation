import { notFound } from "next/navigation";
import { SurahView } from "@/components/surah/SurahView";

export default async function SurahPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const n = Number(id);

  if (!Number.isInteger(n) || n < 1 || n > 114) {
    notFound();
  }

  return <SurahView surahNumber={n} />;
}
