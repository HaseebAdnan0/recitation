// ─────────────────────────────────────────────────────────────────────────
// Transactional email via SMTP (Hostinger mailbox) — SERVER ONLY.
// Used to deliver passwordless magic-link sign-in emails.
// ─────────────────────────────────────────────────────────────────────────

import { BRAND_NAME } from "@/lib/brand";
import nodemailer, { type Transporter } from "nodemailer";

let transport: Transporter | null = null;

/** True when the SMTP env vars needed to send mail are present. */
export function isMailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
  );
}

function getTransport(): Transporter {
  if (transport) return transport;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error("SMTP is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS.");
  }
  const port = SMTP_PORT ? Number(SMTP_PORT) : 465;
  transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    // 465 = implicit TLS; 587 = STARTTLS upgrade.
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transport;
}

/** The From address (falls back to the authenticated mailbox). */
function fromAddress(): string {
  return process.env.MAIL_FROM || process.env.SMTP_USER || "";
}

/** Send a one-time sign-in link. `url` already carries the token. */
export async function sendMagicLink(to: string, url: string): Promise<void> {
  const text = [
    `Sign in to ${BRAND_NAME}:`,
    "",
    url,
    "",
    "This link expires in 15 minutes and can be used once.",
    "If you didn't request it, you can ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a">
      <h1 style="font-size:18px;margin:0 0 16px">Sign in to ${BRAND_NAME}</h1>
      <p style="font-size:14px;line-height:1.6;margin:0 0 20px">
        Click the button below to finish signing in.
      </p>
      <p style="margin:0 0 24px">
        <a href="${url}" style="display:inline-block;background:#059669;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:10px 18px;border-radius:10px">
          Sign in
        </a>
      </p>
      <p style="font-size:12px;line-height:1.6;color:#64748b;margin:0">
        This link expires in 15 minutes and can be used once. If you didn't
        request it, ignore this email.
      </p>
    </div>`;

  await getTransport().sendMail({
    from: fromAddress(),
    to,
    subject: `Your sign-in link for ${BRAND_NAME}`,
    text,
    html,
  });
}
