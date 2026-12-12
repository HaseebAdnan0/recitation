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
          AyahTV is a tool for making Quran recitation videos. Making videos is free, and paid plans add more. It is run by {MAKER_NAME}. {META_APP_MANAGER}{" "}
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

      <LegalSection id="paid-plans" title="Paid plans">
        <p>
          The{" "}
          <Link href="/pricing" className={LEGAL_LINK_CLASS}>
            pricing page
          </Link>{" "}
          lists each plan and its price. Paddle is the merchant of record: you buy from Paddle, and the{" "}
          <LegalLink href="https://www.paddle.com/legal/checkout-buyer-terms">Paddle Buyer Terms</LegalLink> cover the
          payment.
        </p>
        <p>
          A plan renews every month, and Paddle charges you until you cancel. If you switch plans, Paddle charges or
          credits the difference for the rest of the month. If a payment fails, Paddle tries again for a while, and the
          plan stops if none goes through.
        </p>
      </LegalSection>

      <LegalSection id="refunds" title="Canceling and refunds">
        <p>
          Cancel at any time on your{" "}
          <Link href="/account" className={LEGAL_LINK_CLASS}>
            account page
          </Link>
          . You keep the plan until the end of the month you paid for, and are not charged again. Your account and
          projects stay, with the limits of the Free plan.
        </p>
        <p>
          To ask for a refund, email us or contact Paddle at <LegalLink href="https://paddle.net">paddle.net</LegalLink>{" "}
          within 14 days of the payment. Paddle decides refunds under its{" "}
          <LegalLink href="https://www.paddle.com/legal/refund-policy">refund policy</LegalLink>. Any right to a refund
          you have by law still applies.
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
