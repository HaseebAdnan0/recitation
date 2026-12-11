import { NextResponse } from "next/server";
import { connectedAccount, describeConnection } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

/** GET — what Meta reports about the connected account. Never includes the token. */
export async function GET() {
  const account = await connectedAccount();
  if (!account) return NextResponse.json({ error: "Connect Instagram first." }, { status: 401 });
  return NextResponse.json(await describeConnection(account));
}
