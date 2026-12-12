"use client";

import { useState } from "react";
import { Field, FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { SubjectFields } from "@/components/videos/SubjectFields";
import { toLocalInput } from "@/lib/content-plan/calendar";
import { addPostedVideo } from "@/lib/content-plan/client";
import { PLATFORM_NAMES, readPostLink } from "@/lib/content-plan/post-links";
import { POST_PLATFORMS, type PlanItem, type PostPlatform, type VideoSubject } from "@/lib/content-plan/types";
import { messageOf } from "@/lib/request-json";

const NO_SUBJECT: VideoSubject = { title: "", passage: null, reciter: null };

/** Record a video that was posted outside AyahTV. */
export function MarkPostedDialog({
  item,
  onClose,
  onDone,
}: {
  /** The planned video that went out, if it was planned. */
  item: PlanItem | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [subject, setSubject] = useState<VideoSubject>(item ?? NO_SUBJECT);
  const [platform, setPlatform] = useState<PostPlatform>(item?.platforms[0] ?? "tiktok");
  const [link, setLink] = useState("");
  const [postedAt, setPostedAt] = useState(() => toLocalInput(new Date()));
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const url = readPostLink(platform, link);
    if (!url) return setError(`Enter the https link to the video on ${PLATFORM_NAMES[platform]}.`);
    setIsBusy(true);
    setError(null);
    try {
      await addPostedVideo({
        title: subject.title,
        passage: subject.passage,
        reciter: subject.reciter,
        platform,
        url,
        externalId: null,
        durationMs: null,
        planItemId: item?.id ?? null,
        postedAt: new Date(postedAt).toISOString(),
      });
      onDone();
    } catch (err) {
      setError(messageOf(err));
      setIsBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={item ? "Mark as posted" : "Add posted video"}>
      <form onSubmit={save} className="max-h-[75vh] space-y-3 overflow-y-auto p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Platform">
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value as PostPlatform)}
              className={FIELD_CLASS}
            >
              {POST_PLATFORMS.map((value) => (
                <option key={value} value={value}>
                  {PLATFORM_NAMES[value]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Posted at">
            <input
              type="datetime-local"
              value={postedAt}
              onChange={(e) => setPostedAt(e.target.value)}
              required
              className={FIELD_CLASS}
            />
          </Field>
        </div>
        <Field label="Link">
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://"
            required
            className={FIELD_CLASS}
          />
        </Field>
        {!item && (
          <SubjectFields
            subject={subject}
            onChange={(change) => setSubject((current) => ({ ...current, ...change }))}
          />
        )}
        {error && <FormError>{error}</FormError>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="primary" disabled={isBusy}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
