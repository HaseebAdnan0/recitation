import { YOUTUBE_DESCRIPTION_MAX, YOUTUBE_TITLE_MAX, youtubeText } from "@/lib/publish/limits";
import { composePost, videoTitle, type PostSubject } from "@/lib/publish/post-text";
import { readHashtags } from "@/lib/publish/reel";
import type { YouTubeDetails } from "@/lib/publish/youtube";

const EDUCATION_CATEGORY = "27";

/** What YouTube is told about an autopilot's video, which goes public at `publishAt`. */
export function youtubeDetails(subject: PostSubject, publishAt: string, madeForKids: boolean): YouTubeDetails {
  const { caption, hashtags } = composePost(subject);
  return {
    title: youtubeText(videoTitle(subject, undefined, YOUTUBE_TITLE_MAX), YOUTUBE_TITLE_MAX),
    description: youtubeText([caption, hashtags].filter(Boolean).join("\n\n"), YOUTUBE_DESCRIPTION_MAX),
    tags: readHashtags(hashtags).map((tag) => tag.replace(/^#/, "")),
    categoryId: EDUCATION_CATEGORY,
    language: "en",
    audioLanguage: "ar",
    privacy: "private",
    publishAt,
    madeForKids,
    notifySubscribers: true,
    embeddable: true,
    license: "youtube",
    alteredContent: false,
  };
}
