import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL } from "@/lib/brand";
import { PLANS } from "@/lib/plans/plans";
import { PRICING_LINK_TEXT, quotaMessage } from "@/lib/usage/limits";

describe("quotaMessage", () => {
  it("points to the pricing page, with email as another way", () => {
    const message = quotaMessage(0, PLANS.free.aiMinutes);
    expect(message).toContain(PRICING_LINK_TEXT);
    expect(message).toContain(CONTACT_EMAIL);
  });

  it("offers only email on the biggest plan", () => {
    const message = quotaMessage(0, PLANS.agency.aiMinutes);
    expect(message).not.toContain(PRICING_LINK_TEXT);
    expect(message).toContain(CONTACT_EMAIL);
  });
});
