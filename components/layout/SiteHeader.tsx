"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthControl } from "@/components/auth/AuthControl";
import { useSession } from "@/components/auth/SessionProvider";
import { InstagramAccount } from "@/components/publish/InstagramAccount";
import { Logo } from "@/components/layout/Logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Library" },
  { href: "/studio", label: "Studio" },
  { href: "/clips", label: "Clips" },
  { href: "/community", label: "Community" },
];

/** Pages reached from the library. */
const LIBRARY_PATHS = ["/recordings", "/surah"];

function isActive(href: string, pathname: string): boolean {
  if (href !== "/") return pathname.startsWith(href);
  return pathname === "/" || LIBRARY_PATHS.some((path) => pathname.startsWith(path));
}

/** Global top bar: brand, primary nav, and the account control. */
export function SiteHeader() {
  const pathname = usePathname();
  const { user } = useSession();

  const nav =
    user?.role === "admin"
      ? [...NAV, { href: "/admin/reports", label: "Reports" }, { href: "/admin/plans", label: "Plans" }]
      : NAV;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-4 px-5 pt-2 sm:h-14 sm:flex-nowrap sm:px-8 sm:pt-0">
        <div className="contents sm:flex sm:items-center sm:gap-5">
          <Link href="/" className="flex">
            <Logo />
          </Link>
          <nav className="order-last -mx-2.5 flex w-full items-center overflow-x-auto py-1 sm:order-none sm:mx-0 sm:w-auto sm:gap-1 sm:py-0">
            {nav.map((item) => {
              const active = isActive(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-lg px-2 py-1.5 text-sm sm:px-2.5 transition-colors",
                    active ? "text-fg" : "text-muted hover:text-fg",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <InstagramAccount look="icon" />
          <AuthControl />
        </div>
      </div>
    </header>
  );
}
