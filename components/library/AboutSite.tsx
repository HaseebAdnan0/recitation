import Link from "next/link";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { LEGAL_LINK_CLASS } from "@/components/legal/LegalPage";
import type { MessageKey } from "@/lib/i18n/dictionaries/en";
import { getTranslator } from "@/lib/i18n/server";

const FEATURES: { title: MessageKey; body: MessageKey }[] = [
  { title: "aboutSite.videoTitle", body: "aboutSite.videoBody" },
  { title: "aboutSite.clipsTitle", body: "aboutSite.clipsBody" },
  { title: "aboutSite.postTitle", body: "aboutSite.postBody" },
];

/** What the site does, with links to the privacy policy and terms. */
export async function AboutSite() {
  const t = await getTranslator();
  return (
    <section id="about" aria-labelledby="about-heading" className="mt-16 scroll-mt-20 border-y border-border py-12">
      <h2 id="about-heading" className="font-display text-3xl text-fg">
        {t("aboutSite.title", { brand: BRAND_NAME })}
      </h2>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
        {t("aboutSite.body", { brand: BRAND_NAME })}
      </p>
      <dl className="mt-8 grid gap-8 sm:grid-cols-3">
        {FEATURES.map(({ title, body }) => (
          <div key={title}>
            <dt className="font-medium text-fg">{t(title)}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted">{t(body)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-2xl text-sm leading-relaxed text-muted">
        {t.rich("aboutSite.links", {
          privacy: (
            <Link href="/privacy-policy" className={LEGAL_LINK_CLASS}>
              {t("aboutSite.privacy")}
            </Link>
          ),
          terms: (
            <Link href="/terms" className={LEGAL_LINK_CLASS}>
              {t("aboutSite.terms")}
            </Link>
          ),
          email: (
            <a href={`mailto:${CONTACT_EMAIL}`} className={LEGAL_LINK_CLASS}>
              <bdi>{CONTACT_EMAIL}</bdi>
            </a>
          ),
        })}
      </p>
    </section>
  );
}
