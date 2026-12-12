"use client";

import { useCallback, useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/controls";
import { PageSpinner } from "@/components/ui/Modal";
import type { PlanGrant } from "@/lib/plans/grants";
import { PLANS, type PaidPlanId } from "@/lib/plans/plans";

const PLAN_OPTIONS = (["pro", "team", "agency"] as const).map((id) => ({ value: id, label: PLANS[id].name }));

async function callGrants(method: "GET" | "POST" | "DELETE", body?: object): Promise<{ grants?: PlanGrant[] }> {
  const res = await fetch("/api/admin/plans", {
    method,
    headers: { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as { grants?: PlanGrant[]; error?: string } | null;
  if (!res.ok || !data) throw new Error(data?.error ?? "Something went wrong. Try again.");
  return data;
}

/** Give people Pro or Team for free, and take it back. */
export function PlanGrants() {
  const { user, loading } = useSession();
  const isAdmin = user?.role === "admin";
  const [grants, setGrants] = useState<PlanGrant[] | null>(null);
  const [email, setEmail] = useState("");
  const [plan, setPlan] = useState<PaidPlanId>("pro");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { grants: found = [] } = await callGrants("GET");
    setGrants(found);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    load().catch((err: Error) => {
      setError(err.message);
      setGrants([]);
    });
  }, [isAdmin, load]);

  async function change(method: "POST" | "DELETE", body: object): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await callGrants(method, body);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function give(event: React.FormEvent) {
    event.preventDefault();
    if (await change("POST", { email, plan })) setEmail("");
  }

  function remove(grant: PlanGrant) {
    if (!window.confirm(`Remove free ${PLANS[grant.plan].name} from ${grant.email}?`)) return;
    void change("DELETE", { email: grant.email });
  }

  if (!loading && !isAdmin) {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
        This page is for administrators.
      </div>
    );
  }
  if (loading || !grants) return <PageSpinner />;

  return (
    <div className="space-y-4">
      <form onSubmit={(event) => void give(event)} className="flex flex-wrap items-center gap-2">
        <input
          type="email"
          required
          aria-label="Email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="Account email"
          className="h-10 min-w-0 flex-1 basis-56 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong"
        />
        <div className="w-36">
          <Tabs options={PLAN_OPTIONS} value={plan} onChange={setPlan} />
        </div>
        <Button type="submit" variant="primary" disabled={busy}>
          Give plan
        </Button>
      </form>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {grants.length > 0 && (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-surface">
          {grants.map((grant) => (
            <li key={grant.email} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate text-fg">{grant.email}</span>
              <span className="text-muted">{PLANS[grant.plan].name}</span>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(grant)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
