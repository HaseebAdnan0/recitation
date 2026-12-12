"use client";

import { useSearchParams } from "next/navigation";
import { CommunityBrowser } from "@/components/community/CommunityBrowser";
import { RecordingsBrowser } from "@/components/recordings/RecordingsBrowser";
import { librarySource } from "@/lib/library/source";

/** Every recording in one place: the archive's, or those people shared. */
export function LibraryBrowser() {
  const source = librarySource(useSearchParams().get("from"));
  return source === "shared" ? <CommunityBrowser /> : <RecordingsBrowser />;
}
