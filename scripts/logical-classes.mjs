// Turns physical Tailwind classes (ml-2, text-left) into logical ones (ms-2, text-start), so
// pages mirror in right-to-left languages, and flips back and forward arrows there.
// Safe to run again: node scripts/logical-classes.mjs [--check]

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];

/** Time runs left to right in these, in every language. */
const LEFT_TO_RIGHT_FILES = new Set([
  "components/studio/TimelineDock.tsx",
  "components/studio/BackgroundLane.tsx",
  "components/studio/StudioPreview.tsx",
  "components/studio/FadeControls.tsx",
  "components/passage/WordTrimmer.tsx",
]);

const PREFIXES = {
  ml: "ms",
  mr: "me",
  pl: "ps",
  pr: "pe",
  left: "start",
  right: "end",
  "scroll-ml": "scroll-ms",
  "scroll-mr": "scroll-me",
  "scroll-pl": "scroll-ps",
  "scroll-pr": "scroll-pe",
};
const WHOLE_OR_PREFIXES = {
  "border-l": "border-s",
  "border-r": "border-e",
  "rounded-l": "rounded-s",
  "rounded-r": "rounded-e",
  "rounded-tl": "rounded-ss",
  "rounded-tr": "rounded-se",
  "rounded-bl": "rounded-es",
  "rounded-br": "rounded-ee",
};
const WHOLE = { "text-left": "text-start", "text-right": "text-end" };

const LOGICAL = { ...PREFIXES, ...WHOLE_OR_PREFIXES, ...WHOLE };
const VALUE = String.raw`(?:px|auto|full|none|xs|sm|md|lg|\d*xl|\d[\d./]*|\[[^\]\s]+\]|border[\w/-]*)`;
const CLASS = new RegExp(
  String.raw`(?<=["'\`\s:!]-?)(?:(${Object.keys(PREFIXES).join("|")})(?=-${VALUE}["'\`\s])` +
    String.raw`|(${Object.keys(WHOLE_OR_PREFIXES).join("|")})(?=(?:-${VALUE})?["'\`\s])` +
    String.raw`|(${Object.keys(WHOLE).join("|")})(?=["'\`\s]))`,
  "g",
);

/** Centring with left-1/2 and a negative translate works the same in both directions. */
const isCentring = (line) => /\bleft-1\/2\b/.test(line) && /-translate-x-1\/2\b/.test(line);

/** An `arabic` element is right to left itself, so its right side is where its text starts. */
const isArabicText = (line) => /["'`\s]arabic["'`\s]/.test(line);

/** Back and forward chevrons and arrows. Those with classes of their own are left alone. */
const ARROW = /<svg((?:(?!className)[^>])*)>(\s*<path d="(?:M15 18l-6-6 6-6|M9 18l6-6-6-6|M5 12h14M13 6l6 6-6 6)")/g;

function toLogicalLine(line) {
  if (isCentring(line)) return line;
  const aligned = isArabicText(line) ? line.replace(/\btext-right\b/g, "text-start") : line;
  return aligned.replace(CLASS, (physical) => LOGICAL[physical]);
}

function toLogical(source) {
  return source
    .split("\n")
    .map(toLogicalLine)
    .join("\n")
    .replace(ARROW, '<svg$1 className="rtl:-scale-x-100">$2');
}

const files = ROOTS.flatMap((root) =>
  readdirSync(root, { recursive: true })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => join(root, name).replaceAll("\\", "/")),
).filter((file) => !LEFT_TO_RIGHT_FILES.has(file));

const isCheck = process.argv.includes("--check");
const changed = files.filter((file) => {
  const source = readFileSync(file, "utf8");
  const converted = toLogical(source);
  if (converted === source) return false;
  if (!isCheck) writeFileSync(file, converted);
  return true;
});

console.log(changed.length > 0 ? changed.join("\n") : "Every class is logical already.");
if (isCheck && changed.length > 0) process.exitCode = 1;
