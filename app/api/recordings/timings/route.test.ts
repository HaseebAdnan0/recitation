import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chargeForSeconds } from "@/lib/align/request";
import { fetchRecording, findTimings, publishedTimings, RecordingTooLongError } from "@/lib/recordings/find-timings";
import { savedTimings } from "@/lib/recordings/saved-timings";
import { POST } from "./route";

const RECORDING = vi.hoisted(() => ({
  id: "taraweeh/1",
  kind: "taraweeh",
  surahs: [112],
  audioUrl: "https://archive.org/download/a/b.mp3",
  bytes: null,
}));
const USER_ID = 7;

vi.mock("@/lib/db/client", () => ({ isDbConfigured: () => true }));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: USER_ID }) }));
vi.mock("@/lib/recordings/catalog", () => ({
  findRecording: (id: unknown) => {
    if (id === "published") return { ...RECORDING, id, timingsId: 5 };
    return id === RECORDING.id ? RECORDING : undefined;
  },
}));
vi.mock("@/lib/recordings/haramain/today", () => ({
  latestPrayers: async () => [{ recording: { ...RECORDING, id: "haramain/new" } }],
}));
vi.mock("@/lib/recordings/saved-timings", () => ({ savedTimings: vi.fn() }));
vi.mock("@/lib/recordings/find-timings", () => ({
  fetchRecording: vi.fn(),
  findTimings: vi.fn(),
  publishedTimings: vi.fn(),
  RecordingTooLongError: class extends Error {},
}));
vi.mock("@/lib/align/request", () => ({
  badRequest: (error: string) => NextResponse.json({ error }, { status: 400 }),
  chargeForSeconds: vi.fn(),
}));

const VERSES = [{ verseKey: "112:1", number: 1, startMs: 0, endMs: 60_000 }];
const FOUND = { durationMs: 90_000, result: { verses: VERSES, provider: "openrouter" as const } };
const refund = vi.fn(async () => {});

const open = (id: string = RECORDING.id) =>
  POST(new NextRequest("http://localhost/api/recordings/timings", { method: "POST", body: JSON.stringify({ id }) }));

describe("opening a library recording", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(chargeForSeconds).mockResolvedValue(refund);
    vi.mocked(savedTimings).mockResolvedValue(null);
    vi.mocked(fetchRecording).mockResolvedValue({ durationMs: 90_000, pieces: [] });
    vi.mocked(findTimings).mockResolvedValue(FOUND);
    vi.mocked(publishedTimings).mockResolvedValue(VERSES);
  });

  it("transcribes a new recording and counts its length", async () => {
    const res = await open();
    expect(await res.json()).toMatchObject({ durationMs: 90_000, timings: [{ verseKey: "112:1", endMs: 90_000 }] });
    expect(findTimings).toHaveBeenCalledOnce();
    expect(chargeForSeconds).toHaveBeenCalledWith(USER_ID, 90);
  });

  it("uses saved times without transcribing again, and still counts the length", async () => {
    vi.mocked(savedTimings).mockResolvedValue(FOUND);
    expect((await open()).status).toBe(200);
    expect(fetchRecording).not.toHaveBeenCalled();
    expect(findTimings).not.toHaveBeenCalled();
    expect(chargeForSeconds).toHaveBeenCalledWith(USER_ID, 90);
  });

  it("transcribes a recording with published times, and uses them for ayahs it missed", async () => {
    const missed = { verseKey: "112:2", number: 2, startMs: 60_000, endMs: 90_000 };
    vi.mocked(publishedTimings).mockResolvedValue([{ ...VERSES[0], endMs: 59_000 }, missed]);
    const { timings } = await (await open("published")).json();
    expect(timings).toEqual([VERSES[0], missed]);
    expect(findTimings).toHaveBeenCalledOnce();
    expect(chargeForSeconds).toHaveBeenCalledWith(USER_ID, 90);
  });

  it("falls back to published times when a recording is too long to transcribe", async () => {
    vi.mocked(fetchRecording).mockRejectedValue(new RecordingTooLongError());
    expect(await (await open("published")).json()).toEqual({ timings: VERSES });
    expect(chargeForSeconds).toHaveBeenCalledExactlyOnceWith(USER_ID, 60);
  });

  it("still transcribes when the published times don't load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(publishedTimings).mockRejectedValue(new Error("down"));
    expect((await open("published")).status).toBe(200);
    expect(findTimings).toHaveBeenCalledOnce();
  });

  it.each([RECORDING.id, "published"])("refuses when no minutes are left (%s)", async (id) => {
    vi.mocked(chargeForSeconds).mockResolvedValue(NextResponse.json({ error: "used" }, { status: 429 }));
    expect((await open(id)).status).toBe(429);
    expect(findTimings).not.toHaveBeenCalled();
  });

  it("opens a prayer too new to be in the library's list", async () => {
    expect((await open("haramain/new")).status).toBe(200);
    expect((await open("haramain/unknown")).status).toBe(404);
  });

  it("gives the minutes back when transcription fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(findTimings).mockRejectedValue(new Error("down"));
    expect((await open()).status).toBe(502);
    expect(refund).toHaveBeenCalledOnce();
  });

  it("counts nothing for a recording known to have no ayahs", async () => {
    vi.mocked(savedTimings).mockResolvedValue({ durationMs: 90_000, result: null });
    expect((await open()).status).toBe(422);
    expect(chargeForSeconds).not.toHaveBeenCalled();
  });
});
