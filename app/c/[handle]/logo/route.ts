import { readPublicLogo } from "@/lib/channel/server";

export const runtime = "nodejs";

const DATA_URL_PATTERN = /^data:([^;]+);base64,/;

/** GET: a published channel's logo as an image, for the page and link previews. */
export async function GET(_req: Request, { params }: { params: Promise<{ handle: string }> }) {
  const logo = await readPublicLogo((await params).handle.toLowerCase());
  const [prefix, type] = (logo && DATA_URL_PATTERN.exec(logo)) || [];
  if (!logo || !prefix || !type) return new Response(null, { status: 404 });
  return new Response(Buffer.from(logo.slice(prefix.length), "base64"), {
    headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" },
  });
}
