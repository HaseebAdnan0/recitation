import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/server";
import type { PlatformAccounts } from "@/lib/publish/accounts";
import { listAccounts } from "@/lib/publish/accounts-server";
import { instagramAccounts } from "@/lib/publish/instagram-accounts";
import { isInstagramConfigured } from "@/lib/publish/instagram-server";
import { canSaveYouTube, googleClientId } from "@/lib/publish/youtube-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function youtubeAccounts(): Promise<PlatformAccounts | null> {
  const user = canSaveYouTube() ? await getSessionUser() : null;
  return user && listAccounts(user, "youtube");
}

/** GET — which publishing services this server offers, and the connected accounts. */
export async function GET() {
  const [youtube, instagram] = await Promise.all([
    youtubeAccounts(),
    isInstagramConfigured() ? instagramAccounts() : null,
  ]);
  return NextResponse.json(
    { youtubeClientId: googleClientId(), youtube, instagram },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
