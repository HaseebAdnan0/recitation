import { NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/db/client";

export const approvalNotFound = () =>
  NextResponse.json({ error: "This link has ended or was deleted." }, { status: 404 });

export const ownApprovalNotFound = () => NextResponse.json({ error: "Approval link not found." }, { status: 404 });

/** The response to send where approval links can't work, or null. */
export function approvalsUnavailable(): NextResponse | null {
  if (isDbConfigured()) return null;
  return NextResponse.json({ error: "Approval links are not set up on this server." }, { status: 503 });
}
