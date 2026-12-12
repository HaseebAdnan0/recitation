// ─────────────────────────────────────────────────────────────────────────
// Transactional email via SMTP (Hostinger mailbox) — SERVER ONLY.
// Used to deliver passwordless magic-link sign-in emails.
// ─────────────────────────────────────────────────────────────────────────

import { BRAND_NAME } from "@/lib/brand";
import { emailHtml } from "@/lib/mail/email-html";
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
    "This link expires in 15 minutes and works once.",
    "If you did not request this link, ignore this email.",
  ].join("\n");

  const html = emailHtml({
    heading: `Sign in to ${BRAND_NAME}`,
    body: "Click the button below to finish signing in.",
    button: "Sign in",
    url,
    note: "This link expires in 15 minutes and works once. If you did not request this link, ignore this email.",
  });

  await getTransport().sendMail({
    from: fromAddress(),
    to,
    subject: `Your sign-in link for ${BRAND_NAME}`,
    text,
    html,
  });
}

/** Invite someone to a team. They answer on the site, signed in with this address. */
export async function sendTeamInvitation(to: string, ownerEmail: string, url: string): Promise<void> {
  const heading = `Join ${ownerEmail} on ${BRAND_NAME}`;
  const body = `${ownerEmail} invited you to their ${BRAND_NAME} team. Sign in with ${to} to answer.`;
  const note = "If you do not know this person, ignore this email.";
  await getTransport().sendMail({
    from: fromAddress(),
    to,
    subject: `${ownerEmail} invited you to their ${BRAND_NAME} team`,
    text: [body, "", url, "", note].join("\n"),
    html: emailHtml({ heading, body, button: "See the invitation", url, note }),
  });
}
