import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { AccountPlan } from "@/components/billing/AccountPlan";
import { TeamSection } from "@/components/team/TeamSection";
import { getTranslator } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslator();
  return { title: t("account.title"), robots: { index: false, follow: false } };
}

export default async function AccountPage() {
  const t = await getTranslator();
  return (
    <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-10 sm:px-8">
      <SignInGate title={t("account.title")} body={t("account.signIn")}>
        <h1 className="font-display text-3xl text-fg">{t("account.title")}</h1>
        <div className="mt-8 space-y-4">
          <AccountPlan />
          <TeamSection />
        </div>
      </SignInGate>
    </main>
  );
}
