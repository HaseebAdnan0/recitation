import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";
import { isR2Configured } from "@/lib/storage/r2";

export const reviewNotFound = () =>
  NextResponse.json({ error: "This link has ended or was deleted." }, { status: 404 });

/** The response to send where review links can't work, or null. */
export function reviewsUnavailable(): NextResponse | null {
  if (isDbConfigured() && isR2Configured()) return null;
  return NextResponse.json({ error: "Review links are not set up on this server." }, { status: 503 });
}
