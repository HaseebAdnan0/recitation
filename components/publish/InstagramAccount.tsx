"use client";

import { useState } from "react";
import { FormError } from "@/components/publish/PublishForm";
import { InstagramIcon } from "@/components/publish/InstagramIcon";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useInstagramConnection } from "@/hooks/useInstagramConnection";
import { usePublishing } from "@/hooks/usePublishing";
import { cn } from "@/lib/utils";

/** A button that shows whether Instagram is connected, and opens a dialog to change that. */
export function InstagramAccount({ look }: { look: "icon" | "row" }) {
  const { instagram } = usePublishing();
  const { error, connect, disconnect } = useInstagramConnection();
  const [open, setOpen] = useState(false);

  if (!instagram) return null;
  const { username } = instagram;
  const label = username ? `@${username}` : "Connect Instagram";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={label}
        aria-label={username ? `Instagram, connected as ${username}` : label}
        className={cn(
          "relative flex items-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-emerald/60",
          look === "icon"
            ? "h-9 w-9 justify-center text-muted hover:text-fg"
            : "max-w-full gap-1.5 py-1 text-xs text-emerald hover:underline",
        )}
      >
        <InstagramIcon size={look === "icon" ? 18 : 14} />
        {look === "row" && <span className="truncate">{label}</span>}
        {look === "icon" && username && (
          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald" aria-hidden />
        )}
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Instagram">
        <div className="space-y-4 p-5">
          <p className="text-sm leading-relaxed text-muted">
            {username ? (
              <>
                Connected as <span className="text-fg">@{username}</span>
              </>
            ) : (
              "Post your videos as reels. Needs a Business or Creator account in a Meta business portfolio."
            )}
          </p>
          {error && <FormError>{error}</FormError>}
          <div className="flex justify-end">
            {username ? (
              <Button variant="secondary" onClick={() => void disconnect()}>
                Disconnect
              </Button>
            ) : (
              <Button variant="primary" onClick={connect}>
                Connect Instagram
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
