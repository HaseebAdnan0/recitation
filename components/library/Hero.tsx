import { Eyebrow } from "@/components/ui/controls";
import { LogoMark } from "@/components/layout/Logo";

/** Centered library hero: logo mark, eyebrow, display heading, emerald divider. */
export function Hero() {
  return (
    <header className="flex flex-col items-center text-center">
      <LogoMark className="mb-6 h-20 w-20" />
      <Eyebrow>The Holy Qur&apos;an Library</Eyebrow>
      <h1 className="mt-4 font-display text-5xl leading-[1.05] tracking-tight text-fg sm:text-6xl">
        Explore the
        <br />
        <span className="italic text-gold">Holy Qur&apos;an</span>
      </h1>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-muted">
        Browse all 114 surahs, choose your verses, and craft a beautiful
        translated recitation video.
      </p>
      <div className="relative mt-8 h-px w-40">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald to-transparent blur-sm" />
      </div>
    </header>
  );
}
