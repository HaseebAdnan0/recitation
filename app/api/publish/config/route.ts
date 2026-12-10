import { NextResponse } from "next/server";
import { GOOGLE_CLIENT_ID } from "@/lib/publish/apps";
import { connectedAccount, isInstagramConfigured } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — which publishing services this server offers, and the connected account. */
export async function GET() {
  const account = await connectedAccount();
  return NextResponse.json(
    {
      youtubeClientId: GOOGLE_CLIENT_ID,
      instagram: isInstagramConfigured() ? { username: account?.username ?? null } : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
