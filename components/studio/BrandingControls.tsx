"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/layout/Logo";
import { Eyebrow, Toggle } from "@/components/ui/controls";
import { Dropdown, type DropdownOption } from "@/components/ui/Dropdown";
import { PlanTag } from "@/components/ui/PlanTag";
import { usePlan, usePlanConfig } from "@/hooks/usePlanConfig";
import { BRAND_SITE } from "@/lib/brand";
import {
  AYAHTV_BRANDING,
  AYAHTV_END_LINE,
  END_LINE_MAX,
  END_SITE_MAX,
  LOGO_TYPES,
  type BrandCorner,
  type Branding,
  type BrandLogo,
} from "@/lib/branding/branding";
import { prepareLogo, saveBrandKitSoon } from "@/lib/branding/client";
import { planAllows } from "@/lib/plans/plans";
import { useStudio } from "@/lib/store";

const PRICING_PATH = "/pricing";

const CORNERS: Array<DropdownOption<BrandCorner>> = [
  { value: "top-right", label: "Top right" },
  { value: "top-left", label: "Top left" },
  { value: "bottom-right", label: "Bottom right" },
  { value: "bottom-left", label: "Bottom left" },
];

const TEXT_CLASS =
  "h-10 w-full min-w-0 rounded-xl border border-border bg-surface px-3 text-sm text-fg outline-none transition-colors placeholder:text-faint focus:border-border-strong";

/** A choice only paid plans have: it opens the plans instead. */
const LOCKED = { href: PRICING_PATH, tag: <PlanTag feature="ownBranding" /> };

/** The logo on the video, where it goes, and what the end screen says. */
export function BrandingControls() {
  const { branding: shown, showEndScreen } = usePlanConfig();
  const brandKit = useStudio((s) => s.brandKit);
  const setBrandKit = useStudio((s) => s.setBrandKit);
  const updateConfig = useStudio((s) => s.updateConfig);
  const canBrand = planAllows(usePlan(), "ownBranding");
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const branding = shown ?? AYAHTV_BRANDING;
  const image = branding.image ?? brandKit?.image ?? null;
  const lock = canBrand ? {} : LOCKED;

  /** Change this project, and what the account's next ones start with. */
  const change = (patch: Partial<Branding>) => {
    const kit = { ...(brandKit ?? AYAHTV_BRANDING), ...patch };
    updateConfig({ branding: { ...branding, image, ...patch } });
    setBrandKit(kit);
    saveBrandKitSoon(kit, setError);
  };

  const chooseLogo = (choice: BrandLogo | "upload") => {
    if (choice === "upload" || (choice === "own" && !image)) fileRef.current?.click();
    // A project without branding of its own takes all of the account's.
    else if (choice === "own" && !shown && brandKit) change({ ...brandKit, logo: "own" });
    else if (choice === "own") change({ logo: "own", image });
    else change({ logo: choice });
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      change({ logo: "own", image: await prepareLogo(file) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "This logo could not be read.");
    }
  };

  const logoOptions: Array<DropdownOption<BrandLogo | "upload">> = [
    { value: "ayahtv", label: "AyahTV logo", icon: <LogoMark className="h-5 w-5 shrink-0" /> },
    {
      value: "own",
      label: "Your logo",
      // eslint-disable-next-line @next/next/no-img-element
      icon: image && <img src={image} alt="" className="h-5 w-5 shrink-0 object-contain" />,
      ...lock,
    },
    ...(canBrand && image ? [{ value: "upload" as const, label: "Upload another logo" }] : []),
    { value: "none", label: "No logo", ...lock },
  ];
  const isAyahTv = branding.logo === "ayahtv";

  return (
    <div className="space-y-2">
      <Eyebrow>Branding</Eyebrow>
      <div className="grid grid-cols-2 gap-2">
        <Dropdown
          label="Logo"
          options={logoOptions}
          value={branding.logo}
          onChange={chooseLogo}
          className={branding.logo === "none" ? "col-span-2" : undefined}
        />
        {branding.logo !== "none" && (
          <Dropdown
            label="Logo corner"
            align="right"
            options={CORNERS.map((corner) => (corner.value === branding.corner ? corner : { ...corner, ...lock }))}
            value={branding.corner}
            onChange={(corner) => change({ corner })}
          />
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={LOGO_TYPES.join()}
        aria-label="Your logo"
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
        className="hidden"
      />
      <div className="pt-1">
        <Toggle
          label="End screen"
          checked={showEndScreen}
          onChange={(checked) => updateConfig({ showEndScreen: checked })}
        />
      </div>
      {showEndScreen && canBrand && (
        <div className="grid grid-cols-2 gap-2">
          <input
            aria-label="End screen line"
            placeholder={isAyahTv ? AYAHTV_END_LINE : "Line"}
            value={branding.endLine}
            maxLength={END_LINE_MAX}
            onChange={(e) => change({ endLine: e.target.value })}
            className={TEXT_CLASS}
          />
          <input
            aria-label="End screen site or handle"
            placeholder={isAyahTv ? BRAND_SITE : "Site or @handle"}
            value={branding.endSite}
            maxLength={END_SITE_MAX}
            onChange={(e) => change({ endSite: e.target.value })}
            className={TEXT_CLASS}
          />
        </div>
      )}
      {showEndScreen && !canBrand && (
        <Link
          href={PRICING_PATH}
          className="flex h-10 items-center justify-between rounded-xl border border-border bg-surface px-3 text-sm text-muted transition-colors hover:border-border-strong hover:text-fg"
        >
          Your own end screen text
          <PlanTag feature="ownBranding" />
        </Link>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
