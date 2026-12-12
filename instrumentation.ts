const SWEEP_EVERY_MS = 60 * 60 * 1000;

/** Runs once when the server starts. There is no cron, so the server itself clears expired review videos. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { deleteExpiredReviews } = await import("@/lib/review/server");
  const sweep = () =>
    void deleteExpiredReviews().catch((err) => console.error("Clearing expired review videos failed:", err));
  sweep();
  setInterval(sweep, SWEEP_EVERY_MS).unref();
}
