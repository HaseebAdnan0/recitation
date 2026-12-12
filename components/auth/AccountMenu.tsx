"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { ConnectedAccounts } from "@/components/publish/ConnectedAccounts";
import { useDismiss } from "@/hooks/useDismiss";
import { usePublishing } from "@/hooks/usePublishing";
import type { SessionUser } from "@/lib/community/types";
import { PLANS } from "@/lib/plans/plans";

const LINKS = [
  { href: "/account", label: "Account and team" },
  { href: "/autopilot", label: "Autopilot" },
  { href: "/masjid", label: "Masjid mode" },
  { href: "/channel", label: "Channel page" },
  { href: "/approvals", label: "Client approvals" },
  { href: "/pricing", label: "Plans" },
];

const ADMIN_LINK = { href: "/admin", label: "Admin" };

const ITEM_CLASS =
  "block w-full rounded-lg px-2.5 py-2 text-left text-sm text-fg outline-none transition-colors hover:bg-white/5 focus-visible:bg-white/5";

/** The signed-in user's button in the header: account pages, social accounts and signing out. */
export function AccountMenu({ user }: { user: SessionUser }) {
  const { signOut } = useSession();
  const publishing = usePublishing();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  const name = user.displayName ?? user.email;
  const links = user.role === "admin" ? [...LINKS, ADMIN_LINK] : LINKS;
  const canConnect = Boolean(publishing.instagram || publishing.youtubeClientId);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-label={`Account: ${name}`}
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-2 text-sm font-medium uppercase text-fg outline-none transition-colors hover:border-border-strong focus-visible:ring-2 focus-visible:ring-emerald/60"
      >
        {name.charAt(0)}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(19rem,calc(100vw-2.5rem))] divide-y divide-border rounded-xl border border-border bg-bg-soft shadow-2xl">
          <div className="px-3.5 py-3">
            <p className="truncate text-sm text-fg">{name}</p>
            <p className="text-xs text-muted">{PLANS[user.plan].name} plan</p>
          </div>
          {canConnect && (
            <div className="p-1">
              <ConnectedAccounts {...publishing} />
            </div>
          )}
          <div className="p-1">
            {links.map(({ href, label }) => (
              <Link key={href} href={href} onClick={close} className={ITEM_CLASS}>
                {label}
              </Link>
            ))}
            <button type="button" onClick={() => void signOut()} className={ITEM_CLASS}>
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
