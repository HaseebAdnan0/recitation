import { NextRequest } from "next/server";
import { isAllowedProxyHost, resolveAllowedRedirect } from "@/lib/proxy-hosts";

export const runtime = "nodejs";

/** Cap on redirect hops we'll follow before giving up (anti-SSRF/loop guard). */
const MAX_REDIRECTS = 3;
/** Only media bodies may be streamed back through the proxy. */
const ALLOWED_CONTENT_TYPE_PREFIXES = ["image/", "video/", "audio/"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Content-Type",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
};

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/**
 * Streaming media proxy with Range passthrough. Re-serves allowlisted remote
 * audio/video with permissive CORS so it can be used by WebAudio / drawn to a
 * <canvas> and captured during client-side rendering without tainting.
 */
export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get("url");
  if (!target || !isAllowedProxyHost(target)) {
    return new Response("Forbidden", { status: 403, headers: CORS });
  }

  const range = req.headers.get("range") ?? undefined;

  // Follow redirects manually so every hop is re-checked against the allowlist:
  // `redirect: "follow"` would let an allowlisted host 30x us to an internal /
  // attacker-controlled address (SSRF). Validate each Location before fetching.
  let current = target;
  let upstream: Response;
  for (let hop = 0; ; hop++) {
    try {
      upstream = await fetch(current, {
        headers: range ? { Range: range } : {},
        // Don't forward cookies/credentials, and inspect 3xx ourselves.
        redirect: "manual",
      });
    } catch {
      return new Response("Bad gateway", { status: 502, headers: CORS });
    }

    if (upstream.status < 300 || upstream.status >= 400) break;

    if (hop >= MAX_REDIRECTS) {
      return new Response("Too many redirects", { status: 400, headers: CORS });
    }
    const location = upstream.headers.get("location");
    if (!location) break; // 3xx without a target — let it fall through as-is.
    const next = resolveAllowedRedirect(location, current);
    if (!next) {
      return new Response("Forbidden", { status: 403, headers: CORS });
    }
    current = next;
  }

  // Only stream back genuine media; reject HTML/JSON/etc. that could be used to
  // smuggle non-media content through the permissive-CORS proxy.
  const contentType = upstream.headers.get("content-type") ?? "";
  const isMedia = ALLOWED_CONTENT_TYPE_PREFIXES.some((p) =>
    contentType.toLowerCase().startsWith(p),
  );
  if (!isMedia) {
    return new Response("Unsupported media type", { status: 403, headers: CORS });
  }

  const headers = new Headers(CORS);
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "cache-control", "etag", "last-modified"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (!headers.has("accept-ranges")) headers.set("accept-ranges", "bytes");
  if (!headers.has("cache-control")) headers.set("cache-control", "public, max-age=86400");

  return new Response(upstream.body, { status: upstream.status, headers });
}
