import type { PostText } from "@/lib/publish/reel";

const QUOTE_MAX = 500;
const DEFAULT_HASHTAGS = "#quran #quranrecitation #islam #muslim #tilawah #quranverses";

/** What a video recites, for writing a post about it. */
export interface PostSubject {
  /** Such as "Ali 'Imran 3:133-136". */
  passage: string;
  translation: string;
  reciter: string | null;
}

/** What AI writes. The ayah and reciter are never left to it. */
export interface WrittenPost {
  title: string;
  hook: string;
  hashtags: string[];
}

function shorten(text: string): string {
  if (text.length <= QUOTE_MAX) return text;
  return `${text.slice(0, QUOTE_MAX).replace(/\s+\S*$/, "")}…`;
}

/** A post about the video, with AI's words when there are any. */
export function composePost({ passage, translation, reciter }: PostSubject, written?: WrittenPost): PostText {
  const quote = translation && `“${shorten(translation)}”`;
  const credit = reciter ? `${passage}\nRecited by ${reciter}` : passage;
  return {
    title: written?.title ?? passage,
    caption: [written?.hook, quote, written || reciter ? credit : ""].filter(Boolean).join("\n\n"),
    hashtags: written?.hashtags.join(" ") ?? DEFAULT_HASHTAGS,
  };
}
