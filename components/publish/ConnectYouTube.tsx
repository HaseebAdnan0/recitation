"use client";

import { FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { useAccountConnection } from "@/hooks/useAccountConnection";

/** Shown in place of the upload form until a channel is connected. */
export function ConnectYouTube({ limit, onBack }: { limit: number; onBack: () => void }) {
  const { error, connect } = useAccountConnection("youtube", limit);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Connect your YouTube channel to upload this video. See the{" "}
        <a href="/privacy-policy#youtube" target="_blank" rel="noreferrer" className="underline hover:text-fg">
          privacy policy
        </a>
        .
      </p>
      {error && <FormError>{error}</FormError>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
        <Button variant="primary" onClick={connect}>
          Connect YouTube
        </Button>
      </div>
    </div>
  );
}
