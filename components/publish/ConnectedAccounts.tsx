"use client";

import { useEffect } from "react";
import { InstagramIcon } from "@/components/publish/InstagramIcon";
import { YouTubeIcon } from "@/components/publish/YouTubeIcon";
import { Button } from "@/components/ui/Button";
import { useInstagramConnection } from "@/hooks/useInstagramConnection";
import type { PublishingOptions } from "@/hooks/usePublishing";
import { useYouTubeConnection } from "@/hooks/useYouTubeConnection";
import { loadGoogleSignIn } from "@/lib/publish/youtube";

/** The social accounts videos can be posted to, each with a button to connect or disconnect it. */
export function ConnectedAccounts({ youtubeClientId, instagram }: PublishingOptions) {
  return (
    <>
      {instagram && <InstagramRow username={instagram.username} />}
      {youtubeClientId && <YouTubeRow clientId={youtubeClientId} />}
    </>
  );
}

function InstagramRow({ username }: { username: string | null }) {
  const { error, connect, disconnect } = useInstagramConnection();
  return (
    <AccountRow
      icon={<InstagramIcon />}
      name="Instagram"
      detail={username ? `@${username}` : "Business or Creator account"}
      isConnected={username !== null}
      error={error}
      onConnect={connect}
      onDisconnect={() => void disconnect()}
    />
  );
}

function YouTubeRow({ clientId }: { clientId: string }) {
  const { isConnected, error, connect, disconnect } = useYouTubeConnection(clientId);

  useEffect(() => {
    // A click made before the script arrives reports the problem itself.
    loadGoogleSignIn().catch(() => {});
  }, []);

  return (
    <AccountRow
      icon={<YouTubeIcon />}
      name="YouTube"
      detail={isConnected ? "Connected for this visit" : null}
      isConnected={isConnected}
      error={error}
      onConnect={() => void connect()}
      onDisconnect={disconnect}
    />
  );
}

function AccountRow({
  icon,
  name,
  detail,
  isConnected,
  error,
  onConnect,
  onDisconnect,
}: {
  icon: React.ReactNode;
  name: string;
  detail: string | null;
  isConnected: boolean;
  error: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  return (
    <div className="px-2.5 py-2">
      <div className="flex items-center gap-2.5">
        <span className={isConnected ? "text-emerald" : "text-muted"}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-fg">{name}</span>
          {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
        </span>
        <Button
          size="sm"
          variant={isConnected ? "ghost" : "secondary"}
          aria-label={`${isConnected ? "Disconnect" : "Connect"} ${name}`}
          onClick={isConnected ? onDisconnect : onConnect}
        >
          {isConnected ? "Disconnect" : "Connect"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
