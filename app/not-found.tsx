import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="space-y-2">
        <p className="label-eyebrow text-gold">404</p>
        <h1 className="font-display text-3xl italic text-fg">
          This page doesn&apos;t exist
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted">
          The page you&apos;re looking for couldn&apos;t be found. It may have
          moved, or the link was mistyped.
        </p>
      </div>
      <Link
        href="/"
        className="rounded-xl border border-emerald/40 bg-emerald/10 px-5 py-2.5 text-sm font-medium text-emerald transition-colors hover:border-emerald/70 hover:bg-emerald/20"
      >
        Back to the library
      </Link>
    </div>
  );
}
