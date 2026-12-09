import { LogoMark } from "@/components/layout/Logo";

/** Library hero: logo mark, what the product does, and how. */
export function Hero() {
  return (
    <header className="flex flex-col items-center text-center">
      <LogoMark className="mb-6 h-16 w-16" />
      <h1 className="max-w-xl font-display text-5xl leading-[1.05] tracking-tight text-fg sm:text-6xl">
        Quran recitation videos, ayah by ayah
      </h1>
      <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
        Pick a surah and a reciter, or upload your own recitation. AyahTV times each ayah and
        shows its Arabic text with a translation.
      </p>
    </header>
  );
}
