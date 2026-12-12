"use client";

import { useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";

/** Shows its children to signed-in users, and asks everyone else to sign in. */
export function SignInGate({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  const t = useTranslator();
  const { user, loading, signInAvailable } = useSession();
  const [open, setOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-muted">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (user || !signInAvailable) return children;

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="font-display text-3xl text-fg">{title}</h1>
      <p className="text-sm text-muted">{body}</p>
      <Button variant="primary" onClick={() => setOpen(true)}>
        {t("common.signIn")}
      </Button>
      <SignInDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
