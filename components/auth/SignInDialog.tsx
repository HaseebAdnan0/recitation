"use client";

import { useState } from "react";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Modal, Spinner } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { isValidEmail } from "@/lib/auth/email";

/** Matches how long the server keeps a sign-in link. */
const LINK_MINUTES = 15;

type Status = "idle" | "sending" | "sent" | "error";

/**
 * Passwordless sign-in. Collects an email, asks the server to mail a one-time
 * link, and shows a "check your inbox" confirmation.
 */
export function SignInDialog({
  open,
  onClose,
  reason,
}: {
  open: boolean;
  onClose: () => void;
  /** Why signing in is needed here. */
  reason?: string;
}) {
  const t = useTranslator();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setEmail("");
    setStatus("idle");
    setError(null);
  }

  function handleClose() {
    onClose();
    setTimeout(reset, 0);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = email.trim().toLowerCase();
    if (!isValidEmail(value)) {
      setError(t("signIn.invalidEmail"));
      return;
    }
    setStatus("sending");
    setError(null);
    try {
      const res = await fetch("/api/auth/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: value, next: window.location.pathname }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? t("signIn.failed"));
      }
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : t("signIn.failed"));
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title={t("common.signIn")}>
      <div className="space-y-5 p-5">
        {status === "sent" ? (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-emerald/40 bg-emerald/10 text-emerald">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16v16H4z" opacity="0" />
                <path d="m22 6-10 7L2 6" />
                <path d="M2 6h20v12H2z" />
              </svg>
            </div>
            <div className="text-sm font-medium text-fg">{t("signIn.sentTitle")}</div>
            <p className="text-sm text-muted">
              {t.rich("signIn.sent", { email: <bdi className="text-fg">{email}</bdi>, count: LINK_MINUTES })}
            </p>
            <div className="flex justify-center pt-1">
              <Button variant="ghost" onClick={handleClose}>
                {t("common.done")}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-muted">
              {reason ? `${reason} ` : ""}
              {t("signIn.intro")}
            </p>
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Eyebrow>{t("signIn.email")}</Eyebrow>
              <input
                type="email"
                dir="ltr"
                aria-label={t("signIn.email")}
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={handleClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="emerald" disabled={status === "sending"}>
                {status === "sending" ? (
                  <>
                    <Spinner className="h-4 w-4" /> {t("signIn.sending")}
                  </>
                ) : (
                  t("signIn.send")
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
