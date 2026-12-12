"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { PageSpinner } from "@/components/ui/Modal";
import { PLANS } from "@/lib/plans/plans";
import { messageOf, requestJson } from "@/lib/request-json";
import type { TeamOverview, TeamSeat } from "@/lib/team/types";

const ROW_CLASS = "flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3";

/** Manage the people on your team, answer invitations, or leave a team. */
export function TeamSection() {
  const t = useTranslator();
  const { refresh: refreshSession } = useSession();
  const [team, setTeam] = useState<TeamOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setTeam(await requestJson<TeamOverview>("/api/team"));
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  /** Make a change, then show the team as it is now. Resolves to whether it worked. */
  async function change(action: () => Promise<string | null>): Promise<boolean> {
    setIsBusy(true);
    setError(null);
    setNote(null);
    try {
      setNote(await action());
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    } finally {
      await load();
      setIsBusy(false);
    }
  }

  const invite = (email: string) =>
    change(async () => {
      const { emailed } = await requestJson<{ emailed: boolean }>("/api/team/members", "POST", { email });
      return t(emailed ? "team.emailed" : "team.notEmailed", { email });
    });

  const answer = (id: number, accept: boolean) =>
    change(async () => {
      await requestJson(`/api/team/invitations/${id}`, accept ? "POST" : "DELETE");
      await refreshSession();
      return null;
    });

  function removeSeat({ id, email, joined }: TeamSeat) {
    if (joined && !window.confirm(t("team.confirmRemove", { email }))) return;
    void change(async () => {
      await requestJson(`/api/team/members/${id}`, "DELETE");
      return null;
    });
  }

  function leave() {
    if (!window.confirm(t("team.confirmLeave"))) return;
    void change(async () => {
      await requestJson("/api/team/membership", "DELETE");
      await refreshSession();
      return null;
    });
  }

  if (!team) return error ? <FormError>{error}</FormError> : <PageSpinner />;

  const { owned, membership, invitations } = team;
  return (
    <section aria-label={t("team.title")} className="space-y-4">
      {error && <FormError>{error}</FormError>}
      {note && (
        <p role="status" className="text-sm text-muted">
          {note}
        </p>
      )}

      {invitations.map(({ id, ownerEmail }) => (
        <div key={id} className={ROW_CLASS}>
          <p className="min-w-0 break-words text-sm text-fg">{t("team.invitedYou", { email: ownerEmail })}</p>
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="primary" disabled={isBusy} onClick={() => void answer(id, true)}>
              {t("team.accept")}
            </Button>
            <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => void answer(id, false)}>
              {t("team.decline")}
            </Button>
          </div>
        </div>
      ))}

      {membership && (
        <div className={ROW_CLASS}>
          <div className="min-w-0">
            <p className="truncate text-sm text-fg">{t("team.memberOf", { email: membership.ownerEmail })}</p>
            {!membership.active && <p className="text-xs text-muted">{t("team.theirPlanEnded")}</p>}
          </div>
          <Button size="sm" variant="ghost" disabled={isBusy} onClick={leave}>
            {t("team.leave")}
          </Button>
        </div>
      )}

      {owned && <OwnTeam team={owned} isBusy={isBusy} onInvite={invite} onRemove={removeSeat} />}

      {!owned && !membership && invitations.length === 0 && (
        <p className="text-sm text-muted">
          {t("team.none", { seats: PLANS.team.seats, minutes: PLANS.team.aiMinutes })}
        </p>
      )}

      {(owned?.active || membership?.active) && (
        <Link href="/reviews" className="inline-block text-sm text-muted underline hover:text-fg">
          {t("team.reviewLinks")}
        </Link>
      )}
    </section>
  );
}

function OwnTeam({
  team: { active, maxSeats, seats },
  isBusy,
  onInvite,
  onRemove,
}: {
  team: NonNullable<TeamOverview["owned"]>;
  isBusy: boolean;
  onInvite: (email: string) => Promise<boolean>;
  onRemove: (seat: TeamSeat) => void;
}) {
  const t = useTranslator();
  const [email, setEmail] = useState("");
  const isFull = seats.length >= maxSeats;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (await onInvite(email.trim())) setEmail("");
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium text-fg">{t("team.yours")}</h2>
        <span className="text-xs tabular-nums text-muted">
          {t("team.seats", { used: seats.length + 1, count: maxSeats + 1 })}
        </span>
      </div>
      {!active && (
        <p className="text-sm text-muted">{t("team.planEnded")}</p>
      )}
      {seats.length > 0 && (
        <ul className="space-y-2">
          {seats.map((seat) => (
            <li key={seat.id} className={ROW_CLASS}>
              <div className="min-w-0">
                <div className="truncate text-sm text-fg"><bdi>{seat.email}</bdi></div>
                {!seat.joined && <div className="text-xs text-muted">{t("team.invited")}</div>}
              </div>
              <Button size="sm" variant="ghost" disabled={isBusy} onClick={() => onRemove(seat)}>
                {t("team.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {active && !isFull && (
        <form onSubmit={(e) => void submit(e)} className="flex gap-2">
          <input
            type="email"
            required
            dir="ltr"
            aria-label={t("team.emailLabel")}
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD_CLASS}
          />
          <Button type="submit" variant="primary" disabled={isBusy}>
            {t("team.invite")}
          </Button>
        </form>
      )}
    </div>
  );
}
