import { scriptFamilies } from "@/lib/render/translation-text";

const stylesheets = new Map<string, Promise<void>>();

/** Add a Google Fonts family to the page, once. */
function addFamily(family: string): Promise<void> {
  const existing = stylesheets.get(family);
  if (existing) return existing;
  const added = new Promise<void>((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}&display=swap`;
    link.onload = () => resolve();
    link.onerror = () => {
      stylesheets.delete(family);
      link.remove();
      resolve();
    };
    document.head.append(link);
  });
  stylesheets.set(family, added);
  return added;
}

/** Load the fonts that `text` needs beyond the site's own, only the parts with its letters. */
export async function loadTranslationFonts(text: string): Promise<void> {
  await Promise.all(
    scriptFamilies(text).map(async (family) => {
      await addFamily(family);
      await document.fonts.load(`400 32px "${family}"`, text);
    }),
  );
}
