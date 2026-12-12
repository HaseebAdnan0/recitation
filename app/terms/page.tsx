import type { Metadata } from "next";
import Link from "next/link";
import {
  ContactSection,
  LEGAL_LINK_CLASS,
  LegalLink,
  LegalPage,
  LegalSection,
} from "@/components/legal/LegalPage";
import { BRAND_NAME, MAKER_NAME, META_APP_MANAGER } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Terms of service",
  description: `The terms for using ${BRAND_NAME}.`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service">
      <LegalSection title="Using AyahTV">
        <p>
          AyahTV is a free tool for making Quran recitation videos. It is run by {MAKER_NAME}. {META_APP_MANAGER}{" "}
          manages its Meta app for Instagram posting. By using the site, you agree to these terms and the{" "}
          <Link href="/privacy-policy" className={LEGAL_LINK_CLASS}>
            privacy policy
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="Your content">
        <p>
          You keep the rights to everything you upload. Publishing a recitation to the Community lets AyahTV store and
          play the recording for other visitors, and lets them make videos with the recitation.
        </p>
        <p>
          Upload and publish only what you own or have permission to use. Reciters, photographers and other owners keep
          the rights to their recordings and pictures, so check for permission before you post a video.
        </p>
      </LegalSection>

      <LegalSection title="Respect the Quran">
        <p>
          Check the ayahs, translation and timing before you share a video. Automatic timing makes mistakes. Do not use
          AyahTV to alter or mock the Quran, deceive people, harass anyone, or break the law. Creating, uploading or
          sharing non-consensual intimate imagery (NCII), AI-generated or otherwise, is banned. Admins remove content in
          breach of these rules.
        </p>
      </LegalSection>

      <LegalSection title="YouTube and Instagram">
        <p>
          Uploading to YouTube uses YouTube API Services, and by using the feature you agree to the{" "}
          <LegalLink href="https://www.youtube.com/t/terms">YouTube Terms of Service</LegalLink>. Posting to Instagram
          falls under the <LegalLink href="https://help.instagram.com/581066165581870">Instagram Terms of Use</LegalLink>
          . You are responsible for the videos you post. Neither YouTube nor Instagram endorses AyahTV.
        </p>
      </LegalSection>

      <LegalSection title="No guarantees">
        <p>
          AyahTV is provided as is. The site sometimes breaks, changes or goes offline, so keep your own copies of
          recordings and videos. To the extent the law allows, AyahTV is not liable for losses from using the site.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>Updates to these terms appear on this page with a new date.</p>
      </LegalSection>

      <ContactSection />
    </LegalPage>
  );
}
