"use client";

import Link from "next/link";
import { useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { Button } from "@/components/ui/Button";

/** Header account control: sign-in button, or the signed-in user + sign out. */
export function AuthControl() {
  const { user, loading, signOut } = useSession();
  const [open, setOpen] = useState(false);

  if (loading) {
    return <div className="h-8 w-20 animate-pulse rounded-lg bg-white/5" />;
  }

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/account" className="max-w-[14rem] truncate text-xs text-muted hover:text-fg">
          <span className="hidden sm:inline">{user.displayName ?? user.email}</span>
          <span className="sm:hidden">Account</span>
        </Link>
        <Button size="sm" variant="ghost" onClick={() => void signOut()}>
          Sign out
        </Button>
      </div>
    );
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Sign in
      </Button>
      <SignInDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
