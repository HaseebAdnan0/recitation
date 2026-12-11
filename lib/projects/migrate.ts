import type { StudioProject } from "@/lib/projects/types";
import type { BackgroundAsset, BackgroundClip } from "@/lib/types";

/** How projects kept backgrounds before they had clips: one for the video, and others for some ayahs. */
interface OldBackgrounds {
  config: { background?: BackgroundAsset | null };
  segments: Array<{ background?: BackgroundAsset }>;
}

/** Turn a saved project of any age into one that the Studio can open. */
export function migrateProject(saved: StudioProject & Partial<OldBackgrounds>): StudioProject {
  const project = withBackgroundClips(saved);
  if (project.version) return project;
  // Old projects say "ayah" because phrases did not exist yet, not by choice.
  return { ...project, config: { ...project.config, textSplit: "phrase" } };
}

function withBackgroundClips(saved: StudioProject & Partial<OldBackgrounds>): StudioProject {
  if (saved.config.backgrounds) return saved;
  const { background: main, ...config } = saved.config as StudioProject["config"] & OldBackgrounds["config"];
  const oldSegments = saved.segments as Array<StudioProject["segments"][number] & { background?: BackgroundAsset }>;
  const segments = oldSegments.map((segment) => {
    const rest = { ...segment };
    delete rest.background;
    return rest;
  });

  const clips: BackgroundClip[] = [];
  if (oldSegments.some(({ background }) => background)) {
    for (const { background: own, startMs, endMs } of oldSegments) {
      const background = own ?? main;
      if (!background) continue;
      const last = clips.at(-1);
      if (last?.background.url === background.url) last.durationMs = (last.durationMs ?? 0) + endMs - startMs;
      else clips.push({ id: `bg-${clips.length}`, background, durationMs: endMs - startMs });
    }
  } else if (main) {
    clips.push({ id: "bg-0", background: main });
  }
  return { ...saved, segments, config: { ...config, backgrounds: clips } };
}
