import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { MasjidMode } from "@/components/masjid/MasjidMode";

const SUMMARY = "Turn a salah recording into clips with your masjid's name and logo.";

export const metadata: Metadata = { title: "Masjid mode", description: SUMMARY };

export default function MasjidPage() {
  return (
    <SignInGate title="Sign in to use Masjid mode" body={SUMMARY}>
      <main className="mx-auto w-full max-w-5xl space-y-6 px-5 pb-24 pt-10 sm:px-8">
        <h1 className="font-display text-3xl text-fg">Masjid mode</h1>
        <MasjidMode />
      </main>
    </SignInGate>
  );
}
