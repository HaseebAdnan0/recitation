import { Spinner } from "@/components/ui/Modal";

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <Spinner className="h-8 w-8 text-emerald" />
      <p className="text-sm text-muted">Loading…</p>
    </div>
  );
}
