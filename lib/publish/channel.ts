/** Tells open pages what happened in the Instagram popup, and when the account is disconnected. */
export const INSTAGRAM_CHANNEL = "ayahtv-instagram";

export type InstagramResult = "connected" | "cancelled" | "failed";

export type InstagramMessage = InstagramResult | "disconnected";
