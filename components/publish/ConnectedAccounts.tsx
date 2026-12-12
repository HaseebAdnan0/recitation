"use client";

import { useEffect } from "react";
import { InstagramIcon } from "@/components/publish/InstagramIcon";
import { YouTubeIcon } from "@/components/publish/YouTubeIcon";
import { Button } from "@/components/ui/Button";
import { useAccountConnection } from "@/hooks/useAccountConnection";
import type { PublishingOptions } from "@/hooks/usePublishing";
import { useYouTubeConnection } from "@/hooks/useYouTubeConnection";
import {
  PLATFORM_NAMES,
  type AccountStatus,
  type Platform,
  type PlatformAccounts,
  type SocialAccount,
} from "@/lib/publish/accounts";
import { loadGoogleSignIn } from "@/lib/publish/youtube";

const PLATFORM_ICONS: Record<Platform, React.ReactNode> = { youtube: <YouTubeIcon />, instagram: <InstagramIcon /> };

const STATUS_TEXT: Record<AccountStatus, string | null> = {
  ready: null,
  expired: "Connect again",
  "over-limit": "Over your plan's limit",
};

/** The social accounts videos can be posted to, with buttons to connect and disconnect them. */
export function ConnectedAccounts({ youtubeClientId, youtube, instagram }: PublishingOptions) {
  return (
    <>
      {instagram && <PlatformRows platform="instagram" {...instagram} />}
      {youtube && <PlatformRows platform="youtube" {...youtube} />}
      {!youtube && youtubeClientId && <YouTubeRow clientId={youtubeClientId} />}
    </>
  );
}

function PlatformRows({ platform, accounts, limit }: PlatformAccounts & { platform: Platform }) {
  const { error, connect, disconnect } = useAccountConnection(platform, limit);
  const name = PLATFORM_NAMES[platform];
  const canReconnect = accounts.some(({ status }) => status === "expired");
  return (
    <div className="px-2.5 py-2">
      <div className="flex items-center gap-2.5">
        <span className={accounts.length > 0 ? "text-emerald" : "text-muted"}>{PLATFORM_ICONS[platform]}</span>
        <span className="min-w-0 flex-1 text-sm text-fg">{name}</span>
        <span className="text-xs tabular-nums text-muted">
          {accounts.length} of {limit}
        </span>
        {(accounts.length < limit || canReconnect) && (
          <Button size="sm" variant="secondary" aria-label={`Connect ${name}`} onClick={connect}>
            {canReconnect ? "Reconnect" : accounts.length > 0 ? "Add" : "Connect"}
          </Button>
        )}
      </div>
      {accounts.map((account) => (
        <AccountItem key={account.id} account={account} onDisconnect={() => void disconnect(account.id)} />
      ))}
      <AccountError>{error}</AccountError>
    </div>
  );
}

function AccountItem({ account, onDisconnect }: { account: SocialAccount; onDisconnect: () => void }) {
  const status = STATUS_TEXT[account.status];
  return (
    <div className="mt-1 flex items-center gap-2 ps-7">
      {account.picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={account.picture} alt="" referrerPolicy="no-referrer" className="h-5 w-5 shrink-0 rounded-full" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-fg">{account.name}</span>
        {status && <span className="block text-xs text-muted">{status}</span>}
      </span>
      <Button size="sm" variant="ghost" aria-label={`Disconnect ${account.name}`} onClick={onDisconnect}>
        Disconnect
      </Button>
    </div>
  );
}

function AccountError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-xs text-red-300">
      {children}
    </p>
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
      <AccountError>{error}</AccountError>
    </div>
  );
}
