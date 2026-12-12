"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { Button } from "@/components/ui/Button";

const ImportRecitationDialog = dynamic(
  () => import("@/components/import/ImportRecitationDialog").then((module) => module.ImportRecitationDialog),
  { ssr: false },
);

/** Header button for making a video from your own recitation. */
export function ImportRecitationButton() {
  const t = useTranslator();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button size="sm" variant="secondary" data-tour="home-import" aria-label={t("nav.import")} onClick={() => setOpen(true)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className="hidden sm:inline">{t("nav.import")}</span>
      </Button>
      {open && <ImportRecitationDialog onClose={() => setOpen(false)} />}
    </>
  );
}
