import { NextRequest, NextResponse } from "next/server";
import { connectedAccount } from "@/lib/publish/instagram-accounts";
import { describeConnection } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

/** GET ?accountId — what Meta reports about the connected account. Never includes the token. */
export async function GET(req: NextRequest) {
  const account = await connectedAccount(req.nextUrl.searchParams.get("accountId"));
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });
  return NextResponse.json(await describeConnection(account));
}
