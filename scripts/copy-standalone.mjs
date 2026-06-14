// Post-build copy step for Next.js standalone output.
//
// `output: "standalone"` produces a self-contained server under
// `.next/standalone/`, but it does NOT bundle `public/` or `.next/static`.
// This script copies both into the standalone tree so the folder can be
// deployed as-is (e.g. to Hostinger Node.js hosting). It is wired as the
// `postbuild` npm script, so a plain `npm run build` makes it self-sufficient.
//
// Cross-platform (uses node:fs/promises `cp`, recursive). No-ops gracefully
// when there is no standalone output (e.g. a dev/non-standalone build).

import { cp, access } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const standaloneDir = resolve(root, ".next/standalone");

async function exists(p) {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (!(await exists(standaloneDir))) {
    console.log(
      "[copy-standalone] .next/standalone not found — skipping (no standalone output).",
    );
    return;
  }

  // public/ → .next/standalone/public/
  if (await exists(resolve(root, "public"))) {
    await cp(resolve(root, "public"), resolve(standaloneDir, "public"), {
      recursive: true,
    });
    console.log("[copy-standalone] copied public/ → .next/standalone/public/");
  } else {
    console.log("[copy-standalone] no public/ directory — skipping.");
  }

  // .next/static → .next/standalone/.next/static
  if (await exists(resolve(root, ".next/static"))) {
    await cp(
      resolve(root, ".next/static"),
      resolve(standaloneDir, ".next/static"),
      { recursive: true },
    );
    console.log(
      "[copy-standalone] copied .next/static → .next/standalone/.next/static",
    );
  } else {
    console.log("[copy-standalone] no .next/static directory — skipping.");
  }

  console.log("[copy-standalone] done.");
}

main().catch((err) => {
  console.error("[copy-standalone] failed:", err);
  process.exit(1);
});
