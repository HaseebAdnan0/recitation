import { NextResponse } from "next/server";
import { connectedAccount, isInstagramConfigured } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET — which publishing services this server offers, and the connected account. */
export async function GET() {
  const account = await connectedAccount();
  return NextResponse.json(
    {
      youtubeClientId: process.env.GOOGLE_CLIENT_ID || null,
      instagram: isInstagramConfigured() ? { username: account?.username ?? null } : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
