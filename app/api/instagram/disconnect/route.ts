import { NextResponse } from "next/server";
import { clearedAccountCookie } from "@/lib/publish/instagram-server";

export const runtime = "nodejs";

/** POST — forget the connected Instagram account. */
export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(...clearedAccountCookie());
  return res;
}
