import type { Metadata } from "next";
import { SignInGate } from "@/components/auth/SignInGate";
import { LectureCaptions } from "@/components/lectures/LectureCaptions";

const SUMMARY = "Captions for an Arabic lecture or khutbah, translated if you like, with every ayah quoted in its verified text.";

export const metadata: Metadata = { title: "Lecture captions", description: SUMMARY };

export default function LecturesPage() {
  return (
    <SignInGate title="Sign in to caption a lecture" body={SUMMARY}>
      <main className="mx-auto w-full max-w-5xl space-y-6 px-5 pb-24 pt-10 sm:px-8">
        <h1 className="font-display text-3xl text-fg">Lecture captions</h1>
        <LectureCaptions />
      </main>
    </SignInGate>
  );
}
