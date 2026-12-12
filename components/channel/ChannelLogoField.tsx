"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/Button";
import { LOGO_TYPES } from "@/lib/branding/branding";
import { prepareLogo } from "@/lib/branding/client";
import { messageOf } from "@/lib/request-json";

export function ChannelLogoField({
  logo,
  onChange,
  onError,
}: {
  logo: string | null;
  onChange: (logo: string | null) => void;
  onError: (message: string | null) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);

  async function upload(file: File | undefined) {
    if (!file) return;
    onError(null);
    try {
      onChange(await prepareLogo(file));
    } catch (err) {
      onError(messageOf(err));
    }
  }

  return (
    <div className="flex items-center gap-2">
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="Logo" className="h-12 w-12 rounded-lg object-contain" />
      )}
      <Button type="button" size="sm" onClick={() => fileRef.current?.click()}>
        {logo ? "Change logo" : "Add logo"}
      </Button>
      {logo && (
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
          Remove
        </Button>
      )}
      <input
        ref={fileRef}
        type="file"
        accept={LOGO_TYPES.join()}
        aria-label="Logo file"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
        className="hidden"
      />
    </div>
  );
}
