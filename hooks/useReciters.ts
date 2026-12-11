"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { LIKE_ERROR, sendLike, toggledLike } from "@/lib/recordings/send-like";
import { reciterLikeId, type ReciterSummary, type RecordingLike } from "@/lib/recordings/types";

const LOAD_ERROR = "The reciters did not load. Reload the page to try again.";

/** The library's reciters, most popular first, and liking them. */
export function useReciters() {
  const { user } = useSession();
  const userId = user?.id;
  const [reciters, setReciters] = useState<ReciterSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);

  useEffect(() => {
    let current = true;
    fetch("/api/recordings/reciters", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ reciters: ReciterSummary[] }>;
      })
      .then((data) => current && setReciters(data.reciters))
      .catch(() => current && setError(LOAD_ERROR));
    return () => {
      current = false;
    };
  }, [userId]);

  function showLike(id: string, like: RecordingLike) {
    setReciters((prev) => prev && prev.map((r) => (r.id === id ? { ...r, like } : r)));
  }

  async function toggleLike({ id, like }: ReciterSummary) {
    if (!like) return;
    if (!user) {
      setSignInOpen(true);
      return;
    }
    setError(null);
    const after = toggledLike(like);
    showLike(id, after);
    try {
      showLike(id, await sendLike(reciterLikeId(id), after.mine));
    } catch {
      showLike(id, like);
      setError(LIKE_ERROR);
    }
  }

  return { reciters, error, toggleLike, signInOpen, closeSignIn: () => setSignInOpen(false) };
}
