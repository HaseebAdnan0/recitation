"use client";

import { useEffect, useState } from "react";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button } from "@/components/ui/Button";

const COPIED_MS = 2000;

const hasShareMenu = () => Boolean(navigator.share) && window.matchMedia("(pointer: coarse)").matches;

/** Shares a link: the share menu on a phone, a copied link elsewhere. */
export function ShareLink({
  path,
  title,
  label,
}: {
  /** Builds the address to share, from the site's root. */
  path: () => string;
  title?: string;
  label?: string;
}) {
  const t = useTranslator();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function share() {
    const url = new URL(path(), window.location.origin).href;
    try {
      if (hasShareMenu()) await navigator.share({ url, title });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch (err) {
      const dismissed = err instanceof DOMException && err.name === "AbortError";
      if (!dismissed) window.prompt(t("common.copyLink"), url);
    }
  }

  return (
    <Button size="sm" variant="secondary" onClick={() => void share()} aria-live="polite">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 15V3M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
      </svg>
      {copied ? t("common.linkCopied") : (label ?? t("common.share"))}
    </Button>
  );
}
