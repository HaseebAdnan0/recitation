"use client";

import { FIELD_CLASS } from "@/components/publish/PublishForm";
import { Button } from "@/components/ui/Button";
import { CHANNEL_LINKS_MAX, LINK_LABEL_MAX, LINK_URL_MAX, type ChannelLink } from "@/lib/channel/types";

export function ChannelLinksField({
  links,
  onChange,
}: {
  links: ChannelLink[];
  onChange: (links: ChannelLink[]) => void;
}) {
  const changeAt = (index: number, patch: Partial<ChannelLink>) =>
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));

  return (
    <fieldset className="space-y-2">
      <legend className="mb-1.5 text-sm text-muted">Links</legend>
      {links.map(({ label, url }, index) => (
        <div key={index} className="flex gap-2">
          <input
            required
            aria-label="Link name"
            placeholder="Name"
            maxLength={LINK_LABEL_MAX}
            value={label}
            onChange={(e) => changeAt(index, { label: e.target.value })}
            className={`${FIELD_CLASS} max-w-36`}
          />
          <input
            required
            type="url"
            pattern="https://.+"
            title="An address that starts with https://"
            aria-label="Link address"
            placeholder="https://"
            maxLength={LINK_URL_MAX}
            value={url}
            onChange={(e) => changeAt(index, { url: e.target.value })}
            className={FIELD_CLASS}
          />
          <Button type="button" variant="ghost" onClick={() => onChange(links.filter((_, i) => i !== index))}>
            Remove
          </Button>
        </div>
      ))}
      {links.length < CHANNEL_LINKS_MAX && (
        <Button type="button" size="sm" onClick={() => onChange([...links, { label: "", url: "" }])}>
          Add link
        </Button>
      )}
    </fieldset>
  );
}
