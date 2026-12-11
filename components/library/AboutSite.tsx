import Link from "next/link";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { LEGAL_LINK_CLASS } from "@/components/legal/LegalPage";

const FEATURES = [
  {
    title: "Make a recitation video",
    body: "Pick a surah and a reciter, or upload your own audio. The Studio sets the Arabic text and a translation in time with the recitation, over a background you choose.",
  },
  {
    title: "Find short clips",
    body: "Upload a long recitation, such as a night of Taraweeh. AyahTV recognizes the ayahs and suggests complete passages for reels and shorts.",
  },
  {
    title: "Post your video",
    body: "Download the finished video, share from your phone, or post straight to your own YouTube channel or Instagram account.",
  },
];

/** What the site does, with links to the privacy policy and terms. */
export function AboutSite() {
  return (
    <section id="about" aria-labelledby="about-heading" className="mt-16 scroll-mt-20 border-y border-border py-12">
      <h2 id="about-heading" className="font-display text-3xl text-fg">
        What {BRAND_NAME} does
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
        {BRAND_NAME} is a free website for making Quran recitation videos. Your browser builds each video on your own
        device. This page is public, and making videos needs only a free account.
      </p>
      <dl className="mt-8 grid gap-8 sm:grid-cols-3">
        {FEATURES.map(({ title, body }) => (
          <div key={title}>
            <dt className="font-medium text-fg">{title}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted">{body}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-2xl text-sm leading-relaxed text-muted">
        Read the{" "}
        <Link href="/privacy-policy" className={LEGAL_LINK_CLASS}>
          privacy policy
        </Link>{" "}
        and{" "}
        <Link href="/terms" className={LEGAL_LINK_CLASS}>
          terms
        </Link>
        , or email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className={LEGAL_LINK_CLASS}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </section>
  );
}
