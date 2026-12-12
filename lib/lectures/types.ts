import type { LectureCaption } from "@/lib/lectures/captions";

/** What POST /api/lectures answers. */
export interface LectureResult {
  captions: LectureCaption[];
  isTranslated: boolean;
  warning?: string;
}
