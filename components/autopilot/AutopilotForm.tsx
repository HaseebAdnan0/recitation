"use client";

import { useEffect, useState } from "react";
import { Choices } from "@/components/autopilot/Choices";
import { Field, FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { createAutopilot } from "@/lib/autopilot/client";
import { PLATFORM_NAMES, WEEKDAY_NAMES } from "@/lib/autopilot/labels";
import { PASSAGE_SET_LABELS, PASSAGE_SETS, type PassageSet } from "@/lib/autopilot/passages";
import { PLAN_DAYS, postingSlots } from "@/lib/autopilot/schedule";
import { DEFAULT_MAX_AYAHS, MAX_AYAHS_OPTIONS, type AutopilotInput } from "@/lib/autopilot/types";
import { POST_PLATFORMS } from "@/lib/content-plan/types";
import { listProjects } from "@/lib/projects/client";
import type { ProjectSummary } from "@/lib/projects/types";
import { DEFAULT_RECITER_ID, getReciters, getSurahs, reciterLabel } from "@/lib/quran/api";
import { messageOf } from "@/lib/request-json";

const BRAND_KIT = "brand-kit";
const DEFAULT_SURAH = 1;

const RECITERS = getReciters().map((reciter) => ({ value: String(reciter.id), label: reciterLabel(reciter) }));
const SETS = PASSAGE_SETS.map((value) => ({ value, label: PASSAGE_SET_LABELS[value] }));
const SURAHS = getSurahs().map(({ number, nameSimple }) => ({ value: String(number), label: `${number}. ${nameSimple}` }));
const LENGTHS = MAX_AYAHS_OPTIONS.map((count) => ({ value: String(count), label: `Up to ${count} ayahs` }));
const DAYS = WEEKDAY_NAMES.map((label, value) => ({ value, label }));
const PLATFORMS = POST_PLATFORMS.map((value) => ({ value, label: PLATFORM_NAMES[value] }));

function startingChoices(): AutopilotInput {
  return {
    reciterId: DEFAULT_RECITER_ID,
    projectId: null,
    passageSet: "juz-amma",
    surah: null,
    maxAyahs: DEFAULT_MAX_AYAHS,
    weekdays: [1, 3, 5],
    time: "18:00",
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    platforms: ["youtube"],
  };
}

/** Choose what an autopilot makes and when, and plan its first month. */
export function AutopilotForm({ onSaved, onCancel }: { onSaved: () => void; onCancel: (() => void) | null }) {
  const [input, setInput] = useState(startingChoices);
  const [openedAt] = useState(() => new Date());
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = (patch: Partial<AutopilotInput>) => setInput((current) => ({ ...current, ...patch }));

  useEffect(() => {
    let current = true;
    listProjects().then(
      (found) => current && setProjects(found),
      (err) => current && setError(messageOf(err)),
    );
    return () => {
      current = false;
    };
  }, []);

  const videoCount = input.time ? postingSlots(input, openedAt, PLAN_DAYS).length : 0;
  const canSave = videoCount > 0 && input.platforms.length > 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      await createAutopilot(input);
      onSaved();
    } catch (err) {
      setError(messageOf(err));
      setIsSaving(false);
    }
  }

  function chooseSet(passageSet: PassageSet) {
    edit({ passageSet, surah: passageSet === "surah" ? DEFAULT_SURAH : null });
  }

  return (
    <form onSubmit={save} className="space-y-4 rounded-xl border border-border bg-surface p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Labelled label="Reciter">
          <Dropdown
            label="Reciter"
            options={RECITERS}
            value={String(input.reciterId)}
            onChange={(value) => edit({ reciterId: Number(value) })}
          />
        </Labelled>
        <Labelled label="Style">
          <Dropdown
            label="Style"
            options={[
              { value: BRAND_KIT, label: "My brand kit" },
              ...projects.map(({ id, title }) => ({ value: id, label: title })),
            ]}
            value={input.projectId ?? BRAND_KIT}
            onChange={(value) => edit({ projectId: value === BRAND_KIT ? null : value })}
          />
        </Labelled>
        <Labelled label="Passages">
          <Dropdown label="Passages" options={SETS} value={input.passageSet} onChange={chooseSet} />
        </Labelled>
        {input.surah !== null && (
          <Labelled label="Surah">
            <Dropdown
              label="Surah"
              options={SURAHS}
              value={String(input.surah)}
              onChange={(value) => edit({ surah: Number(value) })}
            />
          </Labelled>
        )}
        {input.passageSet !== "rabbana" && (
          <Labelled label="Each video">
            <Dropdown
              label="Each video"
              options={LENGTHS}
              value={String(input.maxAyahs)}
              onChange={(value) => edit({ maxAyahs: Number(value) })}
            />
          </Labelled>
        )}
        <Field label="Time">
          <input
            type="time"
            required
            value={input.time}
            onChange={(e) => edit({ time: e.target.value })}
            className={FIELD_CLASS}
          />
        </Field>
      </div>
      <Labelled label="Days">
        <Choices label="Days" options={DAYS} chosen={input.weekdays} onChange={(weekdays) => edit({ weekdays })} />
      </Labelled>
      <Labelled label="Post to">
        <Choices label="Post to" options={PLATFORMS} chosen={input.platforms} onChange={(platforms) => edit({ platforms })} />
      </Labelled>
      {input.platforms.some((platform) => platform !== "youtube") && (
        <p className="text-xs text-muted">Only YouTube can be scheduled here. Post the others yourself.</p>
      )}
      {error && <FormError>{error}</FormError>}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={!canSave || isSaving}>
          {isSaving ? "Planning…" : `Plan ${videoCount} videos`}
        </Button>
      </div>
    </form>
  );
}

/** A caption over a control that is not a single input. */
function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-sm text-muted">{label}</span>
      {children}
    </div>
  );
}
