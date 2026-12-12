"use client";

import { useState } from "react";
import { Modal, Spinner } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Eyebrow } from "@/components/ui/controls";
import { isValidEmail } from "@/lib/auth/email";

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
      setError("Enter a valid email address.");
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
        throw new Error(data?.error ?? "Sending the sign-in link failed. Try again.");
      }
      setStatus("sent");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Sending the sign-in link failed. Try again.");
    }
  }

  return (
    <Modal open={open} onClose={handleClose} title="Sign in">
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
            <div className="text-sm font-medium text-fg">Check your inbox</div>
            <p className="text-sm text-muted">
              We sent a sign-in link to <span className="text-fg">{email}</span>.
              The link expires in 15 minutes.
            </p>
            <div className="flex justify-center pt-1">
              <Button variant="ghost" onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-muted">
              {reason ? `${reason} ` : ""}Enter your email to get a one-time sign-in link. No password
              needed.
            </p>
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Eyebrow>Email</Eyebrow>
              <input
                type="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" variant="emerald" disabled={status === "sending"}>
                {status === "sending" ? (
                  <>
                    <Spinner className="h-4 w-4" /> Sending…
                  </>
                ) : (
                  "Send sign-in link"
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
