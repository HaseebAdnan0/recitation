"use client";

import type { ClientDecision, DecisionInput, OwnApproval, PublicApproval } from "@/lib/approval/types";
import { requestJson } from "@/lib/request-json";

export const listApprovals = async () =>
  (await requestJson<{ approvals: OwnApproval[] }>("/api/approvals")).approvals;

/** Make a link to a month such as "2026-03", in this browser's time zone. The path can't be shown again. */
export function createApproval(title: string, month: string): Promise<{ id: string; path: string }> {
  const [year, monthNumber] = month.split("-").map(Number);
  return requestJson("/api/approvals", "POST", {
    title,
    month,
    startsAt: new Date(year, monthNumber - 1, 1).toISOString(),
    endsAt: new Date(year, monthNumber, 1).toISOString(),
  });
}

/** A new link to the same month. The old one stops working. */
export const renewApprovalLink = async (id: string) =>
  (await requestJson<{ path: string }>(`/api/approvals/${id}/link`, "POST")).path;

export const deleteApproval = (id: string) => requestJson(`/api/approvals/${id}`, "DELETE");

export const setItemVideo = (itemId: string, reviewId: string | null) =>
  requestJson("/api/approvals/videos", "PUT", { itemId, reviewId });

export const openApproval = (token: string) => requestJson<PublicApproval>(`/api/approval/${token}`);

export const sendDecision = async (token: string, input: DecisionInput) =>
  (await requestJson<{ decision: ClientDecision }>(`/api/approval/${token}/decisions`, "POST", input)).decision;
