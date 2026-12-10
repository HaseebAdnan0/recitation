const UPDATED = "December 10, 2026";
export const LEGAL_LINK_CLASS = "text-fg underline underline-offset-2 hover:text-emerald";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-24 pt-10 sm:px-8">
      <h1 className="font-display text-3xl text-fg">{title}</h1>
      <p className="mt-2 text-sm text-faint">Last updated {UPDATED}</p>
      <div className="mt-8 space-y-8">{children}</div>
    </main>
  );
}

export function LegalSection({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 space-y-3 text-sm leading-relaxed text-muted">
      <h2 className="text-base font-medium text-fg">{title}</h2>
      {children}
    </section>
  );
}

export function LegalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={LEGAL_LINK_CLASS}>
      {children}
    </a>
  );
}

/** How to reach the site owner. Hidden until the server has CONTACT_EMAIL. */
export function ContactSection() {
  const email = process.env.CONTACT_EMAIL;
  if (!email) return null;
  return (
    <LegalSection id="contact" title="Contact">
      <p>
        Email{" "}
        <a href={`mailto:${email}`} className={LEGAL_LINK_CLASS}>
          {email}
        </a>
        .
      </p>
    </LegalSection>
  );
}
