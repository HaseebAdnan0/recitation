import type { StudioProject } from "@/lib/projects/types";
import type { BackgroundAsset } from "@/lib/types";

// A project can't be saved as it is: object URLs die with the page. Packing
// swaps each one for the recording's own address, or for a key to the file.

const LOCAL_PREFIX = "local:";

const isObjectUrl = (url: string) => url.startsWith("blob:");
const isFileKey = (url: string) => url.startsWith(LOCAL_PREFIX);

/** Every file key of a project starts with this. */
export function fileKeyPrefix(projectId: string): string {
  return `${LOCAL_PREFIX}${projectId}/`;
}

function withUrls(
  background: BackgroundAsset,
  urlFor: (url: string, part: "background" | "background-preview") => string,
): BackgroundAsset {
  return {
    ...background,
    url: urlFor(background.url, "background"),
    previewImage: urlFor(background.previewImage, "background-preview"),
  };
}

export interface PackedProject {
  project: StudioProject;
  /** Object URLs to keep the files of, by file key. */
  files: Map<string, string>;
}

export function packProject(projectId: string, project: StudioProject): PackedProject {
  const keys = new Map<string, string>();
  const fileKey = (url: string, name: string) => {
    if (!isObjectUrl(url)) return url;
    const key = keys.get(url) ?? `${fileKeyPrefix(projectId)}${name}`;
    keys.set(url, key);
    return key;
  };

  const sources = Object.fromEntries(
    Object.entries(project.sources).map(([id, source]) => [
      id,
      { ...source, url: isObjectUrl(source.url) && source.remoteUrl ? source.remoteUrl : fileKey(source.url, id) },
    ]),
  );
  const background = project.config.background && withUrls(project.config.background, fileKey);
  const segments = project.segments.map((segment) =>
    segment.background
      ? { ...segment, background: withUrls(segment.background, (url, part) => fileKey(url, `${segment.id}-${part}`)) }
      : segment,
  );
  return {
    project: { ...project, sources, segments, config: { ...project.config, background } },
    files: new Map([...keys].map(([url, key]) => [key, url])),
  };
}

/** The file keys a packed project needs, and a name to show for each. */
export function filesNeeded({ sources, segments, config }: StudioProject): Map<string, string> {
  const needed = new Map<string, string>();
  for (const { url, name } of Object.values(sources)) if (isFileKey(url)) needed.set(url, name);
  for (const background of [config.background, ...segments.map((segment) => segment.background)]) {
    if (!background) continue;
    for (const url of [background.url, background.previewImage]) {
      if (isFileKey(url) && !needed.has(url)) needed.set(url, background.id.replace(/^upload-/, ""));
    }
  }
  return needed;
}

/** Undo `packProject`, given an object URL for each file key. */
export function unpackProject(project: StudioProject, urls: Map<string, string>): StudioProject {
  const urlFor = (url: string) => urls.get(url) ?? url;
  const { background } = project.config;
  return {
    ...project,
    segments: project.segments.map((segment) =>
      segment.background ? { ...segment, background: withUrls(segment.background, urlFor) } : segment,
    ),
    sources: Object.fromEntries(
      Object.entries(project.sources).map(([id, source]) => [id, { ...source, url: urlFor(source.url) }]),
    ),
    config: {
      ...project.config,
      background: background && withUrls(background, urlFor),
    },
  };
}
