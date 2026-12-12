import { afterEach, describe, expect, it, vi } from "vitest";
import type { PaddleConfig } from "@/lib/billing/config";
import { readOwner } from "@/lib/billing/owner";
import { createCheckout, customerFor, hasUnfinishedSubscription } from "@/lib/billing/paddle-api";

const CONFIG: PaddleConfig = {
  apiKey: "key",
  clientToken: "test_token",
  webhookSecret: "secret",
  prices: { pro: "pri_pro", team: "pri_team" },
  sandbox: true,
};

function stubPaddle(...replies: { status?: number; body: object }[]) {
  const fetchMock = vi.fn<typeof fetch>();
  for (const { status = 200, body } of replies) fetchMock.mockResolvedValueOnce(Response.json(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("Paddle API calls", () => {
  it("starts a purchase of the plan's price, signed for the user", async () => {
    const fetchMock = stubPaddle({ body: { data: { id: "txn_1" } } });
    expect(await createCheckout(CONFIG, "ctm_1", 7, "team")).toBe("txn_1");

    const [url, init] = fetchMock.mock.calls[0];
    const sent = JSON.parse(String(init?.body));
    expect(url).toBe("https://sandbox-api.paddle.com/transactions");
    expect(sent).toMatchObject({ customer_id: "ctm_1", items: [{ price_id: "pri_team", quantity: 1 }] });
    expect(readOwner(sent.custom_data, CONFIG.apiKey)).toBe(7);
  });

  it("reuses a returning customer, matching the whole email", async () => {
    stubPaddle(
      { status: 409, body: { error: { code: "customer_already_exists" } } },
      {
        body: {
          data: [
            { id: "ctm_other", email: "other@example.com", status: "active" },
            { id: "ctm_1", email: "Someone@example.com", status: "active" },
          ],
        },
      },
    );
    expect(await customerFor(CONFIG, "someone@example.com")).toBe("ctm_1");
  });

  it("spots a subscription our database has not heard of yet", async () => {
    stubPaddle({ body: { data: [{ custom_data: { user_id: "7" } }] } }, { body: { data: [{ custom_data: null }] } });
    expect(await hasUnfinishedSubscription(CONFIG, "ctm_1", 7)).toBe(true);
    expect(await hasUnfinishedSubscription(CONFIG, "ctm_1", 7)).toBe(false);
  });
});
