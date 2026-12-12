import Link from "next/link";
import { getTranslator } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getTranslator();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-6 text-center">
      <div className="space-y-2">
        <p className="label-eyebrow text-gold">404</p>
        <h1 className="font-display text-3xl italic text-fg">
          {t("notFound.title")}
        </h1>
        <p className="mx-auto max-w-md text-sm text-muted">
          {t("notFound.body")}
        </p>
      </div>
      <Link
        href="/"
        className="rounded-xl border border-emerald/40 bg-emerald/10 px-5 py-2.5 text-sm font-medium text-emerald transition-colors hover:border-emerald/70 hover:bg-emerald/20"
      >
        {t("notFound.back")}
      </Link>
    </div>
  );
}
