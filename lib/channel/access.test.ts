import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, PUT } from "@/app/api/channel/route";
import { readPublicChannel, readPublicLogo } from "@/lib/channel/server";
import type { PlanId } from "@/lib/plans/plans";

const state = vi.hoisted(() => ({
  user: null as { id: number; email: string; plan: string } | null,
  ownerPlan: "pro" as string,
  channels: [] as Record<string, unknown>[],
  videosError: null as unknown,
  videos: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/auth/server", () => ({ getSessionUser: async () => state.user }));
vi.mock("@/lib/plans/server", () => ({ planOf: async () => state.ownerPlan }));
vi.mock("@/lib/db/ensure-table", () => ({ ensureTable: async () => {} }));
vi.mock("@/lib/db/client", () => ({
  isDbConfigured: () => true,
  dbExecute: async () => ({ affectedRows: 1 }),
  dbQuery: async (sql: string) => {
    if (!sql.includes("posted_videos")) {
      return sql.includes("is_published = 1") ? state.channels.filter((row) => row.is_published === 1) : state.channels;
    }
    if (state.videosError) throw state.videosError;
    return state.videos;
  },
}));

const OWNER_EMAIL = "owner@example.com";
const channel = {
  handle: "noor-quran",
  name: "Noor",
  bio: "",
  links: [],
  logo: null,
  isPublished: true,
  videoIds: ["shown"],
};
const video = (id: string, url: string) => ({
  id,
  url,
  platform: "youtube",
  title: id,
  surah: 1,
  from_ayah: 1,
  to_ayah: 7,
  reciter: null,
});
const signIn = (plan: PlanId | null) => void (state.user = plan && { id: 1, email: OWNER_EMAIL, plan });
const save = async () => (await PUT(new Request("http://test.local", { method: "PUT", body: JSON.stringify(channel) }))).status;

beforeEach(() => {
  state.ownerPlan = "pro";
  state.videosError = null;
  state.videos = [video("shown", "https://youtu.be/dQw4w9WgXcQ"), video("picked-out", "https://youtu.be/aaaaaaaaaaa")];
  state.channels = [
    {
      user_id: 1,
      handle: channel.handle,
      name: channel.name,
      bio: "",
      links_json: "[]",
      videos_json: JSON.stringify(channel.videoIds),
      logo: "data:image/png;base64,AAAA",
      logo_version: "1",
      is_published: 1,
    },
  ];
});

describe("editing a channel", () => {
  it("needs an account with Pro or more", async () => {
    for (const [plan, status] of [[null, 401], ["free", 403], ["pro", 200], ["agency", 200]] as const) {
      signIn(plan);
      expect(await save()).toBe(status);
    }
  });

  it("has no videos before the table of posted videos exists", async () => {
    signIn("pro");
    state.videosError = { code: "ER_NO_SUCH_TABLE" };
    expect(await (await GET()).json()).toMatchObject({ channel: { handle: channel.handle }, videos: [] });
  });
});

describe("a public channel", () => {
  it("shows the picked videos and nothing private", async () => {
    const shown = await readPublicChannel(channel.handle);
    expect(shown?.videos.map(({ id }) => id)).toEqual(["shown"]);
    expect(Object.keys(shown ?? {}).sort()).toEqual(["bio", "handle", "links", "logoUrl", "name", "videos"]);
  });

  it("leaves out videos without an https address", async () => {
    state.videos = [video("shown", "javascript:alert(1)")];
    expect((await readPublicChannel(channel.handle))?.videos).toEqual([]);
  });

  it("is hidden until published, with its logo", async () => {
    state.channels[0].is_published = 0;
    expect(await readPublicChannel(channel.handle)).toBeNull();
    expect(await readPublicLogo(channel.handle)).toBeNull();
  });

  it("is hidden after a downgrade, and back after an upgrade", async () => {
    state.ownerPlan = "free";
    expect(await readPublicChannel(channel.handle)).toBeNull();
    expect(await readPublicLogo(channel.handle)).toBeNull();
    state.ownerPlan = "team";
    expect(await readPublicChannel(channel.handle)).not.toBeNull();
  });
});
