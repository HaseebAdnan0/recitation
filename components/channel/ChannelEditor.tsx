"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/components/auth/SessionProvider";
import { ChannelLinksField } from "@/components/channel/ChannelLinksField";
import { ChannelLogoField } from "@/components/channel/ChannelLogoField";
import { ChannelVideosField } from "@/components/channel/ChannelVideosField";
import { Field, FIELD_CLASS, FormError } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/controls";
import { PageSpinner } from "@/components/ui/Modal";
import { PlanLink } from "@/components/ui/PlanLink";
import { ShareLink } from "@/components/ui/ShareLink";
import { BRAND_SITE } from "@/lib/brand";
import { loadChannel, saveChannel } from "@/lib/channel/client";
import {
  CHANNEL_BIO_MAX,
  CHANNEL_NAME_MAX,
  HANDLE_MAX,
  HANDLE_MIN,
  type Channel,
  type ChannelVideo,
} from "@/lib/channel/types";
import { planAllows } from "@/lib/plans/plans";
import { messageOf } from "@/lib/request-json";

const NEW_CHANNEL: Channel = { handle: "", name: "", bio: "", links: [], logo: null, isPublished: false, videoIds: [] };

/** The form behind a channel's public page. */
export function ChannelEditor() {
  const { user } = useSession();
  const [channel, setChannel] = useState<Channel | null>(null);
  const [saved, setSaved] = useState<Channel | null>(null);
  const [videos, setVideos] = useState<ChannelVideo[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    loadChannel()
      .then((loaded) => {
        if (!current) return;
        setChannel(loaded.channel ?? NEW_CHANNEL);
        setSaved(loaded.channel);
        setVideos(loaded.videos);
      })
      .catch((err) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, []);

  if (!channel) return error ? <FormError>{error}</FormError> : <PageSpinner />;
  if (!user || !planAllows(user.plan, "channelPage")) {
    return <PlanLink feature="channelPage">Your public channel page</PlanLink>;
  }

  const change = (patch: Partial<Channel>) => setChannel((prev) => prev && { ...prev, ...patch });

  async function save(edited: Channel) {
    setIsSaving(true);
    setError(null);
    try {
      const stored = await saveChannel(edited);
      setChannel(stored);
      setSaved(stored);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setIsSaving(false);
    }
  }

  const isSaved = JSON.stringify(channel) === JSON.stringify(saved);
  const publicPath = saved?.isPublished ? `/c/${saved.handle}` : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save(channel);
      }}
    >
      <fieldset disabled={isSaving} className="space-y-5">
        <Field label={`${BRAND_SITE}/c/`}>
          <input
            required
            minLength={HANDLE_MIN}
            maxLength={HANDLE_MAX}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="your-channel"
            value={channel.handle}
            onChange={(e) => change({ handle: e.target.value.toLowerCase() })}
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="Name">
          <input
            required
            maxLength={CHANNEL_NAME_MAX}
            value={channel.name}
            onChange={(e) => change({ name: e.target.value })}
            className={FIELD_CLASS}
          />
        </Field>
        <Field label="Bio">
          <textarea
            rows={3}
            maxLength={CHANNEL_BIO_MAX}
            value={channel.bio}
            onChange={(e) => change({ bio: e.target.value })}
            className={FIELD_CLASS}
          />
        </Field>
        <ChannelLogoField logo={channel.logo} onChange={(logo) => change({ logo })} onError={setError} />
        <ChannelLinksField links={channel.links} onChange={(links) => change({ links })} />
        <ChannelVideosField videos={videos} shownIds={channel.videoIds} onChange={(videoIds) => change({ videoIds })} />
        <Toggle label="Published" checked={channel.isPublished} onChange={(isPublished) => change({ isPublished })} />
        {error && <FormError>{error}</FormError>}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {publicPath && (
            <>
              <Link href={publicPath} target="_blank" className="px-2 text-sm text-muted underline hover:text-fg">
                View page
              </Link>
              <ShareLink path={() => publicPath} title={saved?.name} label="Copy link" />
            </>
          )}
          <Button type="submit" variant="primary" disabled={isSaving || isSaved}>
            {isSaved ? "Saved" : "Save"}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
