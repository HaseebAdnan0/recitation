/** Where to send someone after signing in, kept to pages of this site. */
export function safeNextPath(value: unknown): string {
  return typeof value === "string" && /^\/(?!\/)[\w\-/]*$/.test(value) ? value : "/";
}
