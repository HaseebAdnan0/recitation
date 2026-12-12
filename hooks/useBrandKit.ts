"use client";

import { useEffect } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { loadBrandKit } from "@/lib/branding/client";
import { planAllows } from "@/lib/plans/plans";
import { useStudio } from "@/lib/store";

/** Loads the account's branding, so new projects start with it. */
export function useBrandKit(): void {
  const { user } = useSession();
  const setBrandKit = useStudio((s) => s.setBrandKit);
  const ownerId = user && planAllows(user.plan, "ownBranding") ? user.id : null;

  useEffect(() => {
    if (ownerId === null) return;
    let current = true;
    loadBrandKit().then(
      (kit) => current && setBrandKit(kit),
      (err) => console.warn("The account's branding did not load", err),
    );
    return () => {
      current = false;
      // The next account must not start projects with this one's branding.
      setBrandKit(null);
    };
  }, [ownerId, setBrandKit]);
}
