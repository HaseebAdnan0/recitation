import { useTranslator } from "@/components/i18n/TranslatorProvider";
import type { PointStatus } from "@/lib/plans/describe";

/** Says a feature is not fully open yet. Takes the color of the text around it. */
export function PointStatusTag({ status }: { status: PointStatus }) {
  const t = useTranslator();
  return (
    <span className="ms-2 inline-block whitespace-nowrap rounded-full border border-current px-2 py-0.5 align-middle text-[11px] leading-none">
      {t(status)}
    </span>
  );
}
