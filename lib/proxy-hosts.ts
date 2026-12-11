/**
 * Allowlisted hosts for the media proxy (`/api/proxy`). The proxy re-serves
 * cross-origin audio/video with permissive CORS so the client-side canvas
 * renderer can draw + capture them without tainting the output.
 */
export const PROXY_HOST_SUFFIXES = [
  // Quran audio CDNs
  "quranicaudio.com",
  "quran.com",
  "tarteel.ai",
  // Haramain Taraweeh recordings streamed with credit from Internet Archive
  "archive.org",
  // yaldosry.com recordings, streamed with the owner's permission
  "altilawat.com",
  // Complete Qurans, streamed from mp3quran.net
  "mp3quran.net",
  // Pexels
  "pexels.com",
  // Vimeo (Pexels video files are sometimes served here)
  "vimeo.com",
  "vimeocdn.com",
];

/**
 * The Cloudflare R2 public host (community audio), parsed from
 * `R2_PUBLIC_BASE_URL`. Server-only: this env var is not `NEXT_PUBLIC_*`, so on
 * the client this is empty — which is fine, since community audio is proxied
 * from `StudioView` directly and only the server's `/api/proxy` enforces this
 * allowlist.
 */
function r2PublicHost(): string | null {
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (!base) return null;
  try {
    return new URL(base).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function isAllowedProxyHost(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (host === r2PublicHost()) return true;
    return PROXY_HOST_SUFFIXES.some(
      (suf) => host === suf || host.endsWith(`.${suf}`),
    );
  } catch {
    return false;
  }
}

/**
 * Resolve a redirect `Location` against the current URL and re-validate it
 * against the allowlist. Returns the absolute target, or `null` if it is
 * unparseable or points at a non-allowlisted host (so the caller can reject).
 */
export function resolveAllowedRedirect(
  location: string,
  currentUrl: string,
): string | null {
  let resolved: string;
  try {
    resolved = new URL(location, currentUrl).toString();
  } catch {
    return null;
  }
  return isAllowedProxyHost(resolved) ? resolved : null;
}

/** Build a same-origin proxied URL for an allowlisted remote media URL. */
export function proxied(url: string): string {
  return `/api/proxy?url=${encodeURIComponent(url)}`;
}
