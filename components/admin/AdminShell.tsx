"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/auth/SessionProvider";
import { PageSpinner } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/plans", label: "Plan grants" },
];

/** The admin pages' heading and side navigation. The API checks access to the data itself. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading } = useSession();

  if (loading) return <PageSpinner />;
  if (user?.role !== "admin") {
    return (
      <div className="rounded-2xl border border-border bg-surface px-4 py-12 text-center text-sm text-muted">
        This page is for administrators.
      </div>
    );
  }

  return (
    <>
      <h1 className="font-display text-3xl text-fg">Admin</h1>
      <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8">
        <nav
          aria-label="Admin"
          className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-surface p-2 lg:sticky lg:top-20 lg:w-56 lg:shrink-0 lg:flex-col"
        >
          {NAV.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
                  active ? "bg-white/10 text-fg" : "text-muted hover:text-fg",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}
