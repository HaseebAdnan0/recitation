"use client";

import { Button } from "@/components/ui/Button";
import { Dropdown } from "@/components/ui/Dropdown";
import { TimestampInput } from "@/components/ui/TimestampInput";
import { quoteText, referenceOf, type AyahLibrary } from "@/lib/lectures/ayah-text";
import { needsTranslation, type AyahQuote, type LectureCaption } from "@/lib/lectures/captions";
import { MACHINE_TRANSLATION } from "@/lib/lectures/srt";
import { textDirection } from "@/lib/render/translation-text";

/** More likely ayahs than this go in a list rather than a button each. */
const MAX_SUGGESTION_BUTTONS = 3;

const FIELD_CLASS =
  "w-full resize-y rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-sm text-fg focus:border-emerald/60 focus:outline-none";

/** One caption: its times, its words or ayah, and the ayahs it may be. */
export function CaptionRow({
  caption,
  library,
  translationLanguage,
  onChange,
  onPlay,
}: {
  caption: LectureCaption;
  library: AyahLibrary;
  /** The language speech was machine translated into, if it was. */
  translationLanguage: string | null;
  onChange: (next: LectureCaption) => void;
  onPlay: () => void;
}) {
  const { quote, suggestions = [], text, translation } = caption;
  const ayah = quote && quoteText(quote, library);
  const showsTranslation = translationLanguage !== null && needsTranslation(caption);
  const confirm = (chosen: AyahQuote) => onChange({ ...caption, quote: chosen, suggestions: undefined });

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onPlay} aria-label="Play this caption">
          ▶
        </Button>
        <TimestampInput label="Start" valueMs={caption.startMs} onChange={(startMs) => onChange({ ...caption, startMs })} />
        <TimestampInput label="End" valueMs={caption.endMs} onChange={(endMs) => onChange({ ...caption, endMs })} />
        {quote && (
          <Button size="sm" variant="ghost" className="ms-auto" onClick={() => onChange({ ...caption, quote: undefined })}>
            Not an ayah
          </Button>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
          <span className="me-auto">Check this: an ayah?</span>
          {suggestions.length <= MAX_SUGGESTION_BUTTONS ? (
            suggestions.map((suggestion) => (
              <Button key={suggestion.verseKey} size="sm" variant="ghost" onClick={() => confirm(suggestion)}>
                {referenceOf(suggestion)}
              </Button>
            ))
          ) : (
            <Dropdown
              label="Ayah"
              placeholder={`${suggestions.length} ayahs`}
              options={suggestions.map((suggestion) => ({ value: suggestion.verseKey, label: referenceOf(suggestion) }))}
              value={undefined}
              onChange={(verseKey) => confirm(suggestions.find((suggestion) => suggestion.verseKey === verseKey)!)}
              className="w-48"
            />
          )}
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...caption, suggestions: undefined })}>
            Not an ayah
          </Button>
        </div>
      )}

      {quote ? (
        ayah ? (
          <div className="space-y-1 rounded-lg border border-emerald/30 bg-emerald/5 px-3 py-2">
            <p dir="rtl" className="font-arabic text-xl leading-loose text-fg">
              {ayah.arabic}
            </p>
            {translationLanguage !== null && ayah.translation && (
              <p dir={textDirection(ayah.translation)} className="text-sm text-fg">
                {ayah.translation}
              </p>
            )}
            <p className="text-xs text-emerald">{ayah.reference}</p>
          </div>
        ) : (
          <p className="text-xs text-muted">Loading {referenceOf(quote)}…</p>
        )
      ) : (
        <>
          <textarea
            aria-label="Caption"
            rows={2}
            dir="rtl"
            value={text}
            onChange={(e) => onChange({ ...caption, text: e.target.value })}
            className={FIELD_CLASS}
          />
          {showsTranslation && (
            <textarea
              aria-label={`${translationLanguage}, ${MACHINE_TRANSLATION.toLowerCase()}`}
              title={MACHINE_TRANSLATION}
              rows={2}
              dir={textDirection(translation ?? "")}
              value={translation ?? ""}
              placeholder={MACHINE_TRANSLATION}
              onChange={(e) => onChange({ ...caption, translation: e.target.value })}
              className={FIELD_CLASS}
            />
          )}
        </>
      )}
    </li>
  );
}
