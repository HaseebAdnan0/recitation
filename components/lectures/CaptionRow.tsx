"use client";

import { Button } from "@/components/ui/Button";
import { TimestampInput } from "@/components/ui/TimestampInput";
import { quoteText, referenceOf, type AyahLibrary } from "@/lib/lectures/ayah-text";
import { needsTranslation, type LectureCaption } from "@/lib/lectures/captions";
import { MACHINE_TRANSLATION } from "@/lib/lectures/srt";
import { textDirection } from "@/lib/render/translation-text";

const FIELD_CLASS =
  "w-full resize-y rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-sm text-fg focus:border-emerald/60 focus:outline-none";

/** One caption: its times, its words or ayah, and whether an ayah needs checking. */
export function CaptionRow({
  caption,
  library,
  isTranslated,
  onChange,
  onPlay,
}: {
  caption: LectureCaption;
  library: AyahLibrary;
  isTranslated: boolean;
  onChange: (next: LectureCaption) => void;
  onPlay: () => void;
}) {
  const { quote, suggestion, text, english } = caption;
  const ayah = quote && quoteText(quote, library);
  const showsEnglish = isTranslated && needsTranslation(caption);

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onPlay} aria-label="Play this caption">
          ▶
        </Button>
        <TimestampInput label="Start" valueMs={caption.startMs} onChange={(startMs) => onChange({ ...caption, startMs })} />
        <TimestampInput label="End" valueMs={caption.endMs} onChange={(endMs) => onChange({ ...caption, endMs })} />
        {quote && (
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onChange({ ...caption, quote: undefined })}>
            Not an ayah
          </Button>
        )}
      </div>

      {suggestion && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-gold">
          <span className="mr-auto">Check this: {referenceOf(suggestion)}?</span>
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...caption, quote: suggestion, suggestion: undefined })}>
            It is this ayah
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onChange({ ...caption, suggestion: undefined })}>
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
            <p className="text-sm text-fg">{ayah.translation}</p>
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
            dir={textDirection(text)}
            value={text}
            onChange={(e) => onChange({ ...caption, text: e.target.value })}
            className={FIELD_CLASS}
          />
          {showsEnglish && (
            <textarea
              aria-label={MACHINE_TRANSLATION}
              title={MACHINE_TRANSLATION}
              rows={2}
              value={english ?? ""}
              placeholder={MACHINE_TRANSLATION}
              onChange={(e) => onChange({ ...caption, english: e.target.value })}
              className={FIELD_CLASS}
            />
          )}
        </>
      )}
    </li>
  );
}
