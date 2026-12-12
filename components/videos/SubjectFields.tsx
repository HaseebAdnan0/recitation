"use client";

import { Field, FIELD_CLASS } from "@/components/publish/PublishForm";
import { VIDEO_TITLE_MAX, type VideoPassage, type VideoSubject } from "@/lib/content-plan/types";
import { getReciters, getSurahs } from "@/lib/quran/api";
import { ayahCount } from "@/lib/quran/segments";

const RECITER_LIST_ID = "video-reciters";
const RECITER_NAMES = [...new Set(getReciters().map(({ name }) => name))];
const SURAHS = getSurahs();
const NO_SURAH = "";

/** Title, ayahs and reciter of a video. */
export function SubjectFields({
  subject: { title, passage, reciter },
  onChange,
}: {
  subject: VideoSubject;
  onChange: (change: Partial<VideoSubject>) => void;
}) {
  function pickSurah(value: string) {
    const surah = Number(value);
    onChange({ passage: surah ? { surah, fromAyah: 1, toAyah: ayahCount(surah) } : null });
  }

  const editPassage = (change: Partial<VideoPassage>) =>
    passage && onChange({ passage: { ...passage, ...change } });

  return (
    <>
      <Field label="Title">
        <input
          value={title}
          onChange={(e) => onChange({ title: e.target.value })}
          maxLength={VIDEO_TITLE_MAX}
          required
          className={FIELD_CLASS}
        />
      </Field>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-3">
        <Field label="Surah">
          <select
            value={passage?.surah ?? NO_SURAH}
            onChange={(e) => pickSurah(e.target.value)}
            className={FIELD_CLASS}
          >
            <option value={NO_SURAH}>Not chosen</option>
            {SURAHS.map(({ number, nameSimple }) => (
              <option key={number} value={number}>
                {number}. {nameSimple}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <input
            type="number"
            min={1}
            max={passage?.toAyah || undefined}
            value={passage?.fromAyah || ""}
            disabled={!passage}
            required
            onChange={(e) => editPassage({ fromAyah: Number(e.target.value) })}
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="To">
          <input
            type="number"
            min={passage?.fromAyah || 1}
            max={passage ? ayahCount(passage.surah) : undefined}
            value={passage?.toAyah || ""}
            disabled={!passage}
            required
            onChange={(e) => editPassage({ toAyah: Number(e.target.value) })}
            className={FIELD_CLASS}
          />
        </Field>
      </div>
      <Field label="Reciter">
        <input
          value={reciter ?? ""}
          onChange={(e) => onChange({ reciter: e.target.value })}
          list={RECITER_LIST_ID}
          className={FIELD_CLASS}
        />
        <datalist id={RECITER_LIST_ID}>
          {RECITER_NAMES.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Field>
    </>
  );
}
