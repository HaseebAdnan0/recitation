import { CONTACT_EMAIL } from "@/lib/brand";

/** A message in which our email address is a link. */
export function MessageText({ text }: { text: string }) {
  const [before, ...rest] = text.split(CONTACT_EMAIL);
  if (rest.length === 0) return text;
  return (
    <>
      {before}
      <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-fg">
        {CONTACT_EMAIL}
      </a>
      {rest.join(CONTACT_EMAIL)}
    </>
  );
}
