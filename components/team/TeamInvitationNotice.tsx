"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { useTranslator } from "@/components/i18n/TranslatorProvider";
import { requestJson } from "@/lib/request-json";
import type { TeamOverview } from "@/lib/team/types";

const TEAM_PATH = "/team";

/** Tells a signed-in user, on any page, that someone invited them to a team. */
export function TeamInvitationNotice() {
  const t = useTranslator();
  const { user } = useSession();
  const isTeamPage = usePathname() === TEAM_PATH;
  const userId = user?.id;
  const [from, setFrom] = useState<{ userId: number; ownerEmail: string } | null>(null);

  // Checks again on leaving the Team page, where invitations get answered.
  useEffect(() => {
    if (userId === undefined || isTeamPage) return;
    let current = true;
    requestJson<TeamOverview>("/api/team")
      .then(({ invitations: [first] }) => current && setFrom(first ? { userId, ownerEmail: first.ownerEmail } : null))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId, isTeamPage]);

  if (!from || from.userId !== userId || isTeamPage) return null;
  return (
    <div role="status" className="border-b border-border bg-surface px-5 py-2 text-center text-sm text-fg">
      {t("team.invitedYou", { email: from.ownerEmail })}{" "}
      <Link href={TEAM_PATH} className="underline">
        {t("team.answer")}
      </Link>
    </div>
  );
}
