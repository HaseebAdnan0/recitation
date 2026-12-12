import { NextRequest, NextResponse } from "next/server";
import { forgetAccount, readAccountId } from "@/lib/publish/instagram-accounts";

export const runtime = "nodejs";

/** POST { accountId } — forget a connected Instagram account. */
export async function POST(req: NextRequest) {
  await forgetAccount(readAccountId(await req.json().catch(() => null)));
  return NextResponse.json({ ok: true });
}
