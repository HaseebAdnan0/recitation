import type { Metadata } from "next";
import { Fragment } from "react";
import { LegalLink, LegalSection } from "@/components/legal/LegalPage";
import { BRAND_NAME, MAKER_LINKS, MAKER_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "About",
  description: `How ${BRAND_NAME} was built, and who made it.`,
};

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="font-display text-3xl text-fg">About {BRAND_NAME}</h1>
      <div className="mt-8 space-y-8">
        <LegalSection title="Who made it">
          <p>
            {BRAND_NAME} was designed and built by {MAKER_NAME}. Making videos is free, so anyone can share the Quran
            with clear Arabic text and a translation.
          </p>
          <p>
            Inspired by <LegalLink href="https://recitation-smoky.vercel.app">Quran Studio</LegalLink>.
          </p>
          <p>
            {MAKER_LINKS.map(({ href, label }, i) => (
              <Fragment key={href}>
                {i > 0 && " · "}
                <LegalLink href={href}>{label}</LegalLink>
              </Fragment>
            ))}
          </p>
        </LegalSection>

        <LegalSection title="How it works">
          <p>
            Your browser builds each video on your own device with WebCodecs, so videos are never rendered on our
            servers. The site runs on Next.js and React.
          </p>
          <p>
            The Arabic text and translations come from the <LegalLink href="https://quran.com">Quran.com</LegalLink>{" "}
            API. Recitations are streamed from their original sources, including yaldosry.com, mp3quran.net and
            archive.org.
          </p>
          <p>
            When you upload your own recitation, speech recognition finds which ayahs are recited and times the text to
            the audio. AI is used for nothing else.
          </p>
        </LegalSection>
      </div>
    </main>
  );
}
