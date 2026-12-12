"use client";

import type { ChannelVideo } from "@/lib/channel/types";
import { PLATFORM_NAMES } from "@/lib/content-plan/labels";

/** Picks which posted videos show on the page. */
export function ChannelVideosField({
  videos,
  shownIds,
  onChange,
}: {
  videos: ChannelVideo[];
  shownIds: string[];
  onChange: (shownIds: string[]) => void;
}) {
  const toggle = (id: string) =>
    onChange(shownIds.includes(id) ? shownIds.filter((shown) => shown !== id) : [...shownIds, id]);

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-muted">Videos</legend>
      {videos.length === 0 && <p className="text-sm text-muted">No posted videos yet.</p>}
      <ul className="max-h-80 overflow-y-auto">
        {videos.map(({ id, title, platform }) => (
          <li key={id}>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-white/5">
              <input
                type="checkbox"
                checked={shownIds.includes(id)}
                onChange={() => toggle(id)}
                className="h-4 w-4 accent-emerald"
              />
              <span className="min-w-0 flex-1 truncate text-fg">{title}</span>
              <span className="text-xs text-muted">{PLATFORM_NAMES[platform]}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
