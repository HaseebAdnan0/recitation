export type Mosque = "makkah" | "madinah";

/** Tested against a credit with everything but letters removed. */
const IMAMS: Array<[imam: string, pattern: RegExp, mosque?: Mosque]> = [
  ["yasser-al-dosari", /dos+[ae]?r[iy]|yas+[ie]r/],
  ["abdulrahman-al-sudais", /sud[ae][iy]+s/],
  ["saud-al-shuraim", /shura?[iy]+m|shurem/],
  ["abdullah-al-juhany", /juha?n[iy]|jeh[ae]?n[iy]/],
  ["maher-al-muaiqly", /mu?[ae]+[iy]?qa?[iy]?l[iy]|mueaqly|maa?h[ie]r/],
  ["bandar-baleelah", /bal[ei]+l/],
  ["khalid-al-ghamdi", /kha+l[ie]d(?:al)?gha+md[iy]/],
  ["khalid-al-ghamdi", /gha+md[iy]/, "makkah"],
  ["mp3quran-30", /saa?d(?:al)?gha+md[iy]/, "madinah"],
  ["al-waleed-al-shamsan", /shamsaa?n/],
  ["badr-al-turki", /turk[iy]|sheikhbadr/],
  ["hassan-bukhari", /bukhari/],
  ["saleh-bin-humaid", /hum[ae][iy]+d|hameed/, "makkah"],
  ["saleh-al-talib", /taa?l[ie]b/, "makkah"],
  ["faisal-ghazzawi", /gha+z+a+w[iy]/],
  ["usama-khayyat", /kha+y+a+t/],
  ["muhammad-al-subayyil", /subb?[ae]?y+[iae]+l/],
  ["mp3quran-160", /kalb?ani/],
  ["mp3quran-72", /arkani/],
  ["salah-al-budair", /bud[ae][iy]+r/],
  ["abdulmohsin-al-qasim", /qaa?s[ie]+m/],
  ["abdullah-al-buayjan", /bu[ae]+[iy]?ja+n|buayjan/],
  ["ahmad-al-hudhaify", /ah(?:a)?m[ae]d(?:al)?hu[dt]h?[ae][iy]+f[iy]?/],
  ["ali-al-hudhaify", /hu[dt]h?[ae][iy]+f[iy]?|hudiafy/],
  ["ahmad-talib-hameed", /hameed|humaid|taa?l[ie]b/, "madinah"],
  ["hussain-al-sheikh", /a+l[ea]?(?:a?sh)?sh(?:ei|ai|ay)kh|hus+a+[iy]?n/],
  ["khalid-al-muhanna", /muha?nn?a/],
  ["muhammad-khalil-al-qari", /khal[ei]+l(?:al)?qa+r(?:[iy]|e+)/],
  ["mahmoud-al-qari", /mahm[ou]+d(?:khal[ei]+l)?(?:al)?qa+r(?:[iy]|e+)/],
  ["salah-ba-uthman", /bauthma+n/],
  ["muhammad-ayyub", /ay+[ou]+b/],
  ["muhammad-barhaji", /b[au]rhaji/],
  ["abdullah-al-qarafi", /q[au]r+a+f[iy]/],
  ["abdulbari-al-thubaity", /thuba[iy]+t[iy]/],
  ["saleh-al-maghamsi", /magha+msi/],
  ["imad-hafidh", /ima+d(?:hafi[dz]h?|zuha[iy]r)/],
  ["abdullah-ali-jabir", /alija+b[ie]r|sheikhja+b[ie]r/],
];

/** A bare "Hudhaify" is the father, unless a more precise credit names the son. */
const LESS_PRECISE: Record<string, string> = { "ali-al-hudhaify": "ahmad-al-hudhaify" };

/** Every imam a credit names. */
export function imamsNamed(credit: string, mosque: Mosque): string[] {
  let letters = credit.toLowerCase().replace(/[^a-z]/g, "");
  const named: string[] = [];
  for (const [imam, pattern, only] of IMAMS) {
    if ((only && only !== mosque) || !pattern.test(letters)) continue;
    named.push(imam);
    letters = letters.replace(new RegExp(pattern, "g"), " ");
  }
  return named;
}

/** The one imam the credits name. Null when they name nobody, several, or contradict each other. */
export function agreedImam(credits: string[][]): string | null {
  if (credits[0]?.length > 1) return null;
  const named = credits.filter((imams) => imams.length === 1).map(([imam]) => imam);
  const precise = named.map((imam) => (named.includes(LESS_PRECISE[imam]) ? LESS_PRECISE[imam] : imam));
  return new Set(precise).size === 1 ? precise[0] : null;
}
