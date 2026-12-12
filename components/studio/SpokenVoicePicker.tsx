import { Dropdown } from "@/components/ui/Dropdown";
import { PlanTag } from "@/components/ui/PlanTag";
import { usePlan } from "@/hooks/usePlanConfig";
import type { SpokenTranslation } from "@/hooks/useSpokenClips";
import { planAllows } from "@/lib/plans/plans";
import { voiceOf, voicesFor } from "@/lib/spoken/voices";
import type { StudioConfig } from "@/lib/types";

const OFF = "off";

/** Who reads the translation after each ayah. Hidden when no one reads the one on screen. */
export function SpokenVoicePicker({
  config,
  spoken: { status, missing },
  onChange,
}: {
  config: StudioConfig;
  spoken: SpokenTranslation;
  onChange: (patch: Partial<StudioConfig>) => void;
}) {
  const isAllowed = planAllows(usePlan(), "spokenTranslation");
  const voices = voicesFor(config.translationId);
  if (voices.length === 0) return null;
  return (
    <div className="space-y-1">
      <Dropdown
        label="Spoken translation"
        options={[
          { value: OFF, label: "Spoken translation: off" },
          ...voices.map(({ id, name }) => ({
            value: id,
            label: `Read by ${name}`,
            ...(isAllowed ? {} : { href: "/pricing", tag: <PlanTag feature="spokenTranslation" /> }),
          })),
        ]}
        value={voiceOf(config)?.id ?? OFF}
        onChange={(id) => onChange({ spokenVoiceId: id === OFF ? null : id })}
      />
      {status === "loading" && <p className="text-xs text-muted">Loading the voice…</p>}
      {status === "failed" && <p className="text-xs text-red-300">The voice failed to load. Turn it off and on again.</p>}
      {missing.length > 0 && <p className="text-xs text-gold">No recording of {missing.join(", ")}.</p>}
    </div>
  );
}
