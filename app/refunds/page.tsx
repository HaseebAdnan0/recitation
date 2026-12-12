import type { Metadata } from "next";
import Link from "next/link";
import { ContactSection, LEGAL_LINK_CLASS, LegalLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { BRAND_NAME, CONTACT_EMAIL } from "@/lib/brand";
import { REFUND_DAYS } from "@/lib/plans/plans";

export const metadata: Metadata = {
  title: "Refund policy",
  description: `How refunds work for ${BRAND_NAME} paid plans.`,
};

export default function RefundsPage() {
  return (
    <LegalPage title="Refund policy">
      <LegalSection title="Refunds">
        <p>
          You can get a full refund within {REFUND_DAYS} days of any payment for a paid plan. You do not need to give a
          reason.
        </p>
        <p>
          Email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className={LEGAL_LINK_CLASS}>
            {CONTACT_EMAIL}
          </a>{" "}
          from the address on your account, or ask Paddle at <LegalLink href="https://paddle.net">paddle.net</LegalLink>.
          Paddle sells the plans as merchant of record and returns the money to the card or account you paid with. The
          plan ends when the refund is made.
        </p>
      </LegalSection>

      <LegalSection title="Canceling">
        <p>
          Cancel at any time on your{" "}
          <Link href="/account" className={LEGAL_LINK_CLASS}>
            account page
          </Link>
          . You keep the plan until the end of the month you paid for, and are not charged again. Your account and
          projects stay, with the limits of the Free plan.
        </p>
      </LegalSection>

      <ContactSection />
    </LegalPage>
  );
}
