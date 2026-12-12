"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/SessionProvider";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { PrayerCard } from "@/components/today/PrayerCard";
import { MessageText } from "@/components/ui/MessageText";
import { dayLabel, type PrayerDay } from "@/lib/recordings/haramain/prayer";
import { prepareForStudio } from "@/lib/recordings/open-in-studio";
import type { Recording } from "@/lib/recordings/types";
import { useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";

export function PrayerDays({ days }: { days: PrayerDay[] }) {
  const router = useRouter();
  const setTimelineProject = useStudio((s) => s.setTimelineProject);
  const { user, signInAvailable } = useSession();
  const [signInOpen, setSignInOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState<{ id: string; status: string } | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  function togglePlay({ id, audioUrl }: Recording) {
    const audio = audioRef.current;
    if (!audio) return;
    if (currentId === id && !audio.paused) {
      audio.pause();
      return;
    }
    setError(null);
    if (currentId !== id) {
      setCurrentId(id);
      audio.src = audioUrl;
    }
    void audio.play().catch(() => {});
  }

  async function makeVideo(recording: Recording) {
    if (!user && signInAvailable) {
      setSignInOpen(true);
      return;
    }
    setError(null);
    setPreparing({ id: recording.id, status: "Starting…" });
    try {
      const { source, ...project } = await prepareForStudio(recording, (status) =>
        setPreparing({ id: recording.id, status }),
      );
      if (!mountedRef.current) return;
      setTimelineProject({ ...project, sources: [source], preserveBackground: true });
      router.push("/studio");
    } catch (err) {
      setError(err instanceof Error ? err.message : "This prayer could not be opened. Try again.");
      setPreparing(null);
    }
  }

  return (
    <>
      {error && (
        <div role="alert" className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-fg">
          <MessageText text={error} />
        </div>
      )}

      {days.map(({ date, prayers }) => (
        <section key={date} aria-labelledby={`day-${date}`} className="mt-8">
          <h2 id={`day-${date}`} className="text-lg font-semibold text-fg">
            {dayLabel(date, "long")}
          </h2>
          <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-3">
            {prayers.map((prayer) => (
              <PrayerCard
                key={prayer.recording.id}
                prayer={prayer}
                playing={playing && currentId === prayer.recording.id}
                studioStatus={preparing?.id === prayer.recording.id ? preparing.status : null}
                studioBusy={preparing !== null}
                onTogglePlay={() => togglePlay(prayer.recording)}
                onMakeVideo={() => void makeVideo(prayer.recording)}
              />
            ))}
          </ul>
        </section>
      ))}

      <SignInDialog open={signInOpen} onClose={() => setSignInOpen(false)} />

      <div
        data-player={currentId ? "open" : undefined}
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg/95 px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur",
          !currentId && "hidden",
        )}
      >
        <audio
          ref={audioRef}
          controls
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => setError("This prayer did not load. Try another one.")}
          className="mx-auto h-10 w-full max-w-7xl"
        />
      </div>
    </>
  );
}
