import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChannelVideoCard } from "@/components/channel/ChannelVideoCard";
import { readPublicChannel } from "@/lib/channel/server";

interface Props {
  params: Promise<{ handle: string }>;
}

/** Shared by the page and its metadata, so one visit reads the channel once. */
const loadChannel = cache(async (handle: string) => {
  await connection();
  return readPublicChannel(handle.toLowerCase());
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const channel = await loadChannel((await params).handle);
  if (!channel) return {};
  const { name, handle, logoUrl } = channel;
  const description = channel.bio || `Quran recitation videos by ${name}.`;
  const path = `/c/${handle}`;
  const images = logoUrl ? [{ url: logoUrl, alt: name }] : undefined;
  return {
    title: name,
    description,
    alternates: { canonical: path },
    openGraph: { title: name, description, url: path, type: "profile", images },
    twitter: { card: "summary", title: name, description, images },
  };
}

export default async function ChannelPage({ params }: Props) {
  const channel = await loadChannel((await params).handle);
  if (!channel) notFound();
  const { name, handle, bio, links, logoUrl, videos } = channel;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-10 px-5 pb-24 pt-12">
      <header className="flex flex-col items-center gap-4 text-center">
        {logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-24 w-24 rounded-2xl object-contain" />
        )}
        <div>
          <h1 className="break-words font-display text-3xl text-fg">{name}</h1>
          <p className="text-sm text-muted">{handle}</p>
        </div>
        {bio && <p className="max-w-xl whitespace-pre-wrap break-words text-sm text-fg">{bio}</p>}
        {links.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2">
            {links.map(({ label, url }, index) => (
              <li key={index}>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener nofollow ugc"
                  className="block rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-fg transition-colors hover:border-border-strong"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        )}
      </header>
      {videos.length > 0 ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => (
            <li key={video.id}>
              <ChannelVideoCard video={video} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-center text-sm text-muted">No videos yet.</p>
      )}
    </main>
  );
}
