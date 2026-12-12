"use client";

import { changePlanItem } from "@/lib/content-plan/client";
import type { PlanItem } from "@/lib/content-plan/types";
import { getReciters } from "@/lib/quran/api";
import { useStudio } from "@/lib/store";

/** Start a Studio project for a planned video that has none, and tie the two together. */
export async function startPlannedVideo({ id, passage, reciter }: PlanItem): Promise<void> {
  if (!passage) return;
  const projectId = crypto.randomUUID();
  await changePlanItem(id, { projectId });
  const { reset, beginSurah, setPassage, updateConfig } = useStudio.getState();
  const reciterId = getReciters().find(({ name }) => name === reciter)?.id;
  reset();
  if (reciterId !== undefined) updateConfig({ reciterId });
  beginSurah(passage.surah);
  setPassage({ fromAyah: passage.fromAyah, toAyah: passage.toAyah });
  useStudio.setState({ projectId });
}
