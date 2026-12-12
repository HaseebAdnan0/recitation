"use client";

import { useState } from "react";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button } from "@/components/ui/Button";

/** Header account control: sign-in button, or the signed-in user's menu. */
export function AuthControl() {
  const t = useTranslator();
  const { user, loading } = useSession();
  const [open, setOpen] = useState(false);

  if (loading) {
    return <div className="h-8 w-20 animate-pulse rounded-lg bg-white/5" />;
  }

  if (user) return <AccountMenu user={user} />;

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        {t("common.signIn")}
      </Button>
      <SignInDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
