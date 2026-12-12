"use client";

import { useEffect, useState } from "react";
import { STANDARD_MAX_RESOLUTION } from "@/lib/plans/studio-config";
import { canExport2160p } from "@/lib/render/export-4k";
import type { AspectRatio, StudioConfig } from "@/lib/types";

/** Says so when this browser will export a 2160p video smaller. */
export function ResolutionNote({ config: { aspectRatio, resolution } }: { config: StudioConfig }) {
  const [unsupported, setUnsupported] = useState<AspectRatio | null>(null);
  const wants2160p = resolution === "2160p";

  useEffect(() => {
    if (!wants2160p) return;
    let current = true;
    void canExport2160p(aspectRatio).then((ok) => current && setUnsupported(ok ? null : aspectRatio));
    return () => {
      current = false;
    };
  }, [wants2160p, aspectRatio]);

  if (!wants2160p || unsupported !== aspectRatio) return null;
  return (
    <p className="text-xs text-gold">
      This browser can&apos;t make 2160p videos, so yours will be {STANDARD_MAX_RESOLUTION}. Try Chrome or Edge on
      another computer.
    </p>
  );
}
