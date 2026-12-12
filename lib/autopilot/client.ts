"use client";

import type { AutopilotInput, AutopilotOverview } from "@/lib/autopilot/types";
import { requestJson } from "@/lib/request-json";

export const loadAutopilots = () => requestJson<AutopilotOverview>("/api/autopilot");

export const createAutopilot = (input: AutopilotInput) => requestJson("/api/autopilot", "POST", input);

export const deleteAutopilot = (id: string) => requestJson(`/api/autopilot/${id}`, "DELETE");

export const pauseAutopilot = (id: string) => requestJson(`/api/autopilot/${id}`, "PATCH", { paused: true });

/** Carry on. Videos whose time has passed get new times. */
export const resumeAutopilot = (id: string) => requestJson(`/api/autopilot/${id}`, "PATCH", { paused: false });

export const planNextMonth = (id: string) => requestJson(`/api/autopilot/${id}/plan`, "POST");

export const markMade = (itemId: string) => requestJson(`/api/autopilot/items/${itemId}`, "PATCH", { status: "made" });
