import { describe, expect, it } from "vitest";
import { AYAHTV_BRANDING, type Branding } from "@/lib/branding/branding";
import { configForPlan } from "@/lib/plans/studio-config";
import { DEFAULT_CONFIG } from "@/lib/store";
import type { StudioConfig } from "@/lib/types";

const noLogo: Branding = { ...AYAHTV_BRANDING, logo: "none" };
const proConfig: StudioConfig = { ...DEFAULT_CONFIG, branding: noLogo, resolution: "2160p" };

describe("configForPlan", () => {
  it("lets paid plans use everything", () => {
    expect(configForPlan(proConfig, "pro")).toBe(proConfig);
    expect(configForPlan(proConfig, "team")).toBe(proConfig);
  });

  it("falls back to AyahTV's branding and 1440p on the free plan", () => {
    expect(configForPlan(proConfig, "free")).toEqual({ ...proConfig, branding: null, resolution: "1440p" });
  });

  it("drops only what the plan lacks", () => {
    expect(configForPlan({ ...proConfig, branding: null }, "free").resolution).toBe("1440p");
    expect(configForPlan({ ...proConfig, resolution: "720p" }, "free")).toMatchObject({ branding: null, resolution: "720p" });
  });

  it("leaves the saved project alone", () => {
    configForPlan(proConfig, "free");
    expect(proConfig).toMatchObject({ branding: noLogo, resolution: "2160p" });
  });

  it("changes nothing in a project without the new settings", () => {
    expect(configForPlan(DEFAULT_CONFIG, "free")).toBe(DEFAULT_CONFIG);
  });
});
