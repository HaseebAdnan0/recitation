"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MasjidSetup } from "@/components/masjid/MasjidSetup";
import { SalahClips } from "@/components/masjid/SalahClips";
import { Button, buttonClass } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { PlanTag } from "@/components/ui/PlanTag";
import { usePlan } from "@/hooks/usePlanConfig";
import type { Masjid } from "@/lib/masjid/masjid";
import { planAllows } from "@/lib/plans/plans";

async function loadMasjid(): Promise<Masjid | null> {
  const res = await fetch("/api/masjid", { cache: "no-store" });
  if (!res.ok) throw new Error("Your masjid did not load. Reload the page.");
  return ((await res.json()) as { masjid: Masjid | null }).masjid;
}

/** From a salah recording to the masjid's own clips, for plans that have it. */
export function MasjidMode() {
  const isAllowed = planAllows(usePlan(), "masjidMode");
  if (isAllowed) return <MasjidHome />;
  return (
    <section className="card flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="flex items-center gap-2 text-sm text-fg">
        Clips from any salah, with your name and logo <PlanTag feature="masjidMode" />
      </p>
      <Link href="/pricing" className={buttonClass({ variant: "primary" })}>
        See plans
      </Link>
    </section>
  );
}

function MasjidHome() {
  /** Undefined while it loads. */
  const [masjid, setMasjid] = useState<Masjid | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    loadMasjid().then(
      (loaded) => current && setMasjid(loaded),
      (err: Error) => current && setError(err.message),
    );
    return () => {
      current = false;
    };
  }, []);

  if (error) return <p role="alert" className="text-sm text-red-300">{error}</p>;
  if (masjid === undefined) return <PageSpinner />;

  const isSetUp = masjid !== null;
  return (
    <>
      {!isSetUp || editing ? (
        <MasjidSetup
          masjid={masjid}
          onSaved={(saved) => {
            setMasjid(saved);
            setEditing(false);
          }}
          onCancel={isSetUp ? () => setEditing(false) : undefined}
        />
      ) : (
        <section className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={masjid.image} alt="" className="h-10 w-10 object-contain" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-fg">{masjid.name}</p>
            {masjid.imam && <p className="truncate text-xs text-muted">{masjid.imam}</p>}
          </div>
          <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
        </section>
      )}
      {isSetUp && <SalahClips masjid={masjid} />}
    </>
  );
}
