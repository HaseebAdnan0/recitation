/** Where the library's recordings come from, kept in the address as `from`. The archive is the default. */
export const LIBRARY_SOURCES = [
  { value: "archive", label: "Archive" },
  { value: "shared", label: "Shared by people" },
] as const;

export type LibrarySource = (typeof LIBRARY_SOURCES)[number]["value"];

const LIBRARY_ANCHOR = "#library";

export function librarySource(from: string | null): LibrarySource {
  return from === "shared" ? "shared" : "archive";
}

/** The library showing recitations people shared, narrowed by `params`. */
export function sharedLibraryPath(params: Record<string, string> = {}): string {
  return `/?${new URLSearchParams({ from: "shared", ...params })}${LIBRARY_ANCHOR}`;
}

/** The search on screen. The home page has more above the library, so its links go to it. */
export function shareSearchPath(): string {
  const { pathname, search } = window.location;
  return `${pathname}${search}${pathname === "/" ? LIBRARY_ANCHOR : ""}`;
}
