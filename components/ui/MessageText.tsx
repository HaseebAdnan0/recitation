import { Fragment } from "react";
import { CONTACT_EMAIL } from "@/lib/brand";
import { PRICING_LINK_TEXT } from "@/lib/usage/limits";

const LINK_CLASS = "underline hover:text-fg";

/** A message in which our email address and the pricing page are links. */
export function MessageText({ text }: { text: string }) {
  const [before, ...rest] = text.split(CONTACT_EMAIL);
  if (rest.length === 0) return <PricingLinks text={text} />;
  return (
    <>
      <PricingLinks text={before} />
      <a href={`mailto:${CONTACT_EMAIL}`} className={LINK_CLASS}>
        {CONTACT_EMAIL}
      </a>
      {rest.join(CONTACT_EMAIL)}
    </>
  );
}

/** Opens in a new tab, so nobody loses the recording they just added. */
function PricingLinks({ text }: { text: string }) {
  return text.split(PRICING_LINK_TEXT).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <a href="/pricing" target="_blank" className={LINK_CLASS}>
          {PRICING_LINK_TEXT}
        </a>
      )}
      {part}
    </Fragment>
  ));
}
