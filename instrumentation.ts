const SWEEP_EVERY_MS = 60 * 60 * 1000;

/** Runs once when the server starts. There is no cron, so the server itself clears expired review and approval links. */
export async function register() {
  // Webpack only leaves these imports out of the edge build when they sit inside this check.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { deleteExpiredReviews } = await import("@/lib/review/server");
    const { deleteExpiredApprovals } = await import("@/lib/approval/server");
    const sweep = () => {
      void deleteExpiredReviews().catch((err) => console.error("Clearing expired review videos failed:", err));
      void deleteExpiredApprovals().catch((err) => console.error("Clearing expired approval links failed:", err));
    };
    sweep();
    setInterval(sweep, SWEEP_EVERY_MS).unref();
  }
}
