import { describe, expect, it } from "vitest";
import { readSubscriptionChange } from "@/lib/billing/subscription-change";

const PRICES = { pro: "pri_pro", team: "pri_team" };

function read(data: object, type = "subscription.updated") {
  return readSubscriptionChange(
    {
      event_type: type,
      occurred_at: "2026-12-12T10:49:43.056742Z",
      data: {
        id: "sub_1",
        customer_id: "ctm_1",
        status: "active",
        canceled_at: null,
        scheduled_change: null,
        items: [{ price: { id: "pri_pro" } }],
        custom_data: null,
        ...data,
      },
    },
    PRICES,
  );
}

describe("readSubscriptionChange", () => {
  it("maps the price to a plan and keeps Paddle's microseconds", () => {
    expect(read({}, "subscription.created")).toMatchObject({
      plan: "pro",
      active: true,
      endsAt: null,
      occurredAt: "2026-12-12 10:49:43.056742",
    });
    expect(read({ items: [{ price: { id: "pri_team" } }] })?.plan).toBe("team");
  });

  it("keeps access while Paddle retries a failed payment", () => {
    expect(read({ status: "past_due" }, "subscription.past_due")).toMatchObject({ active: true, endsAt: null });
  });

  it("removes access when paused", () => {
    expect(read({ status: "paused" }, "subscription.paused")).toMatchObject({ active: false, endsAt: null });
  });

  it("keeps access until the paid month ends after canceling", () => {
    const scheduled_change = { action: "cancel", effective_at: "2027-01-12T10:00:00Z" };
    expect(read({ scheduled_change })).toMatchObject({ active: true, endsAt: new Date("2027-01-12T10:00:00Z") });
  });

  it("ends access once the subscription is canceled", () => {
    const canceled_at = "2027-01-12T10:00:00Z";
    expect(read({ status: "canceled", canceled_at }, "subscription.canceled")).toMatchObject({
      active: false,
      endsAt: new Date(canceled_at),
    });
  });

  it("does not guess a plan for an unknown price", () => {
    expect(read({ items: [{ price: { id: "pri_other" } }] })?.plan).toBeNull();
    expect(read({ items: null })?.plan).toBeNull();
  });

  it("ignores other events, unknown statuses and broken data", () => {
    expect(read({}, "transaction.completed")).toBeNull();
    expect(read({ status: "something_new" })).toBeNull();
    expect(read({ id: undefined })).toBeNull();
    for (const event of [null, "text", {}, { event_type: "subscription.updated" }]) {
      expect(readSubscriptionChange(event, PRICES)).toBeNull();
    }
  });
});
