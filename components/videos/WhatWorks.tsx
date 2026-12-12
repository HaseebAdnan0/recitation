"use client";

import { useEffect, useState } from "react";
import { FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Modal";
import { useAccountConnection } from "@/hooks/useAccountConnection";
import { usePublishing } from "@/hooks/usePublishing";
import { readNumbers } from "@/lib/content-plan/client";
import { lengthOf, rankByViews, reciterOf, surahOf, totalsOf, type Ranked } from "@/lib/content-plan/ranking";
import type { NumbersOutcome, PostedVideo } from "@/lib/content-plan/types";
import { accountChannel } from "@/lib/publish/channel";
import { messageOf } from "@/lib/request-json";

const RANKS_SHOWN = 8;
const UNKNOWN = "–";

const NOTICES: Record<Exclude<NumbersOutcome["status"], "read">, string> = {
  unavailable: "Instagram numbers are not available yet.",
  disconnected: "Connect Instagram to see its numbers.",
  reconnect: "Reconnect Instagram to see its numbers.",
};

const show = (n: number | null) => n?.toLocaleString() ?? UNKNOWN;

/** Totals of the posted videos, and which surahs, reciters and lengths get the most views. */
export function WhatWorks({ posted, onRead }: { posted: PostedVideo[]; onRead: () => void }) {
  const [outcome, setOutcome] = useState<NumbersOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const read = () =>
      readNumbers()
        .then((found) => {
          if (!current) return;
          setOutcome(found);
          setError(null);
          if (found.status === "read") onRead();
        })
        .catch((err) => current && setError(messageOf(err)));
    void read();
    const channel = new BroadcastChannel(accountChannel("instagram"));
    channel.onmessage = read;
    return () => {
      current = false;
      channel.close();
    };
  }, [onRead]);

  const totals = totalsOf(posted);
  const account = outcome?.status === "read" ? outcome.account : null;

  return (
    <div className="space-y-6">
      {error && <FormError>{error}</FormError>}
      <div className="grid grid-cols-3 gap-3">
        <Total label="Posted" value={show(totals.posted)} />
        <Total label="Views" value={show(totals.views)} />
        <Total label="Likes" value={show(totals.likes)} />
      </div>

      {!outcome && !error && <Spinner className="text-muted" />}
      {outcome && outcome.status !== "read" && <InstagramNotice status={outcome.status} />}
      {account && (
        <section className="space-y-2">
          <h2 className="text-sm text-muted">
            @{account.username}, last {account.days} days
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <Total label="Accounts reached" value={show(account.reach)} />
            <Total label="Views" value={show(account.views)} />
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Ranking title="Surahs" ranked={rankByViews(posted, surahOf)} />
        <Ranking title="Reciters" ranked={rankByViews(posted, reciterOf)} />
        <Ranking title="Lengths" ranked={rankByViews(posted, lengthOf)} />
      </div>
      <p className="text-xs text-faint">YouTube numbers are not available yet.</p>
    </div>
  );
}

function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="label-eyebrow">{label}</p>
      <p className="mt-1 text-2xl tabular-nums text-fg">{value}</p>
    </div>
  );
}

function InstagramNotice({ status }: { status: keyof typeof NOTICES }) {
  const { instagram } = usePublishing();
  const { error, connect } = useAccountConnection("instagram", instagram?.limit ?? 1);
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        {NOTICES[status]}
        {status !== "unavailable" && (
          <Button size="sm" onClick={connect}>
            {status === "reconnect" ? "Reconnect" : "Connect"}
          </Button>
        )}
      </div>
      {error && <FormError>{error}</FormError>}
    </div>
  );
}

/** Bars of average views, longest first. */
function Ranking({ title, ranked }: { title: string; ranked: Ranked[] }) {
  const best = ranked[0]?.averageViews || 1;
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-base font-medium text-fg">{title}</h2>
        <span className="text-xs text-muted">Average views</span>
      </div>
      {ranked.length === 0 && <p className="text-sm text-muted">No views yet.</p>}
      <ol className="space-y-2.5">
        {ranked.slice(0, RANKS_SHOWN).map(({ label, videos, averageViews }) => (
          <li key={label} className="space-y-1">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate text-fg">
                {label} <span className="text-xs text-muted">{videos === 1 ? "1 video" : `${videos} videos`}</span>
              </span>
              <span className="tabular-nums text-fg">{averageViews.toLocaleString()}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10">
              <div className="h-full rounded-full bg-emerald" style={{ width: `${(averageViews / best) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
