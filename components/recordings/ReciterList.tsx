"use client";

import Link from "next/link";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { LikeButton } from "@/components/recordings/LikeButton";
import { ShareLink } from "@/components/ui/ShareLink";
import { Spinner } from "@/components/ui/Modal";
import { useUrlParams } from "@/hooks/useUrlParams";
import { useReciters } from "@/hooks/useReciters";
import { reciterPath, RECORDING_RECITERS } from "@/lib/recordings/types";

export function ReciterList() {
  const { reciters, error, toggleLike, signInOpen, closeSignIn } = useReciters();
  const [params, setParams] = useUrlParams();
  const search = params.get("search") ?? "";

  const wanted = search.trim().toLowerCase();
  const nameOf = (id: string) => RECORDING_RECITERS[id] ?? id;
  const found = reciters?.filter(({ id }) => nameOf(id).toLowerCase().includes(wanted));

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setParams({ search: e.target.value })}
          placeholder="Find a reciter"
          aria-label="Find a reciter"
          className="h-10 w-full max-w-sm rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors focus:border-border-strong"
        />
        <ShareLink path={() => window.location.pathname + window.location.search} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      {!reciters && !error && (
        <div className="flex justify-center py-16 text-muted">
          <Spinner className="h-6 w-6" />
        </div>
      )}
      {found?.length === 0 && <p className="text-sm text-muted">No reciters match.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {found?.map((reciter) => (
          <li
            key={reciter.id}
            className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-2 p-4 transition-colors hover:border-border-strong"
          >
            <Link href={reciterPath(reciter.id)} className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-fg">{nameOf(reciter.id)}</span>
              <span className="block text-xs text-muted">
                {reciter.recordings.toLocaleString("en")} {reciter.recordings === 1 ? "recording" : "recordings"}
              </span>
            </Link>
            {reciter.like && (
              <LikeButton like={reciter.like} name={nameOf(reciter.id)} onToggle={() => void toggleLike(reciter)} />
            )}
          </li>
        ))}
      </ul>
      <SignInDialog open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}
