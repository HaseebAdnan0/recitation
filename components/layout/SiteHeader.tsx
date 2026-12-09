"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthControl } from "@/components/auth/AuthControl";
import { useSession } from "@/components/auth/SessionProvider";
import { Logo } from "@/components/layout/Logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Library" },
  { href: "/studio", label: "Studio" },
  { href: "/clips", label: "Clips" },
  { href: "/community", label: "Community" },
];

/** Global top bar: brand, primary nav, and the account control. */
export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useSession();

  const nav =
    user?.role === "admin"
      ? [...NAV, { href: "/admin/reports", label: "Reports" }]
      : NAV;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex">
            <Logo />
          </Link>
          <nav className="flex items-center gap-1">
            {nav.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-2.5 py-1.5 text-sm transition-colors",
                    active ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <AuthControl />
      </div>
    </header>
  );
}
