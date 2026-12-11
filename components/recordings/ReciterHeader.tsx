"use client";

import { SignInDialog } from "@/components/auth/SignInDialog";
import { LikeButton } from "@/components/recordings/LikeButton";
import { useReciters } from "@/hooks/useReciters";
import { RECORDING_RECITERS } from "@/lib/recordings/types";

export function ReciterHeader({ id }: { id: string }) {
  const { reciters, error, toggleLike, signInOpen, closeSignIn } = useReciters();
  const name = RECORDING_RECITERS[id];
  const reciter = reciters?.find((r) => r.id === id);

  return (
    <header className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="font-display text-3xl text-fg">{name}</h1>
        {reciter?.like && <LikeButton like={reciter.like} name={name} onToggle={() => void toggleLike(reciter)} />}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <SignInDialog open={signInOpen} onClose={closeSignIn} />
    </header>
  );
}
