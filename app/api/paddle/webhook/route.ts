import { NextRequest, NextResponse } from "next/server";
import { paddleConfig } from "@/lib/billing/config";
import { isPaddleSignatureValid } from "@/lib/billing/signature";
import { readSubscriptionChange } from "@/lib/billing/subscription-change";
import { applySubscriptionChange } from "@/lib/billing/subscriptions";
import { isDbConfigured } from "@/lib/db/client";

export const runtime = "nodejs";

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** POST: subscription events from Paddle. Any answer but 200 makes Paddle send the event again. */
export async function POST(req: NextRequest) {
  const config = paddleConfig();
  if (!config || !isDbConfigured()) {
    return NextResponse.json({ error: "Paid plans are not set up on this server." }, { status: 503 });
  }

  const rawBody = await req.text();
  if (!isPaddleSignatureValid(req.headers.get("paddle-signature"), rawBody, config.webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const change = readSubscriptionChange(parseJson(rawBody), config.prices);
  if (!change) return NextResponse.json({ ignored: true });

  try {
    await applySubscriptionChange(change, config.apiKey);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("paddle/webhook failed:", err instanceof Error ? err.message : "unknown error");
    return NextResponse.json({ error: "The event was not stored." }, { status: 500 });
  }
}
