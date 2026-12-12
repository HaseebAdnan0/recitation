import { SURAHS } from "../../../data/surahs.ts";

/** The site's other spellings of a surah, by number, as `surahKey` writes them. */
const SPELLINGS: Record<number, string> = {
  1: "fatiha fatihah",
  2: "baqara bakara baqra baqrah",
  3: "alimran aleimran aalimran imran aalemran aleemran alimraan",
  4: "nisa nissa",
  5: "maida maidah maeda",
  6: "anam anaam",
  7: "araf araaf",
  8: "anfal",
  9: "tuba tawba tauba taubah tawbah",
  10: "yunus younus yunis younis",
  11: "hud hood",
  12: "yusuf yousuf yousef yusof yoosuf",
  13: "rad raad",
  14: "ibrahim ibraheem",
  15: "hijr",
  16: "nahl",
  17: "isra israa baniisrail",
  18: "kahf kahaf",
  19: "maryam mariam mariyam",
  20: "taha",
  21: "anbiya ambiya anbiyaa anbia",
  22: "haj hajj",
  23: "muminun muminoon mominun muminum mumenoon",
  24: "nur noor",
  25: "furqan",
  26: "shuara shuaraa shuaara",
  27: "naml",
  28: "qasas qassas",
  29: "ankabut ankaboot",
  30: "rum room",
  31: "luqman lukman",
  32: "sajda sajdah",
  33: "ahzab",
  34: "saba",
  35: "fatir",
  36: "yasin yaseen yaasin",
  37: "safat saffat",
  38: "sad saad",
  39: "zumar zumr",
  40: "ghafir gafir mumin ghaafir",
  41: "fusilat fussilat fusilaat hamimsajda",
  42: "shura shuraa shoora",
  43: "zukhruf",
  44: "dukhan",
  45: "jathiya jathiyah",
  46: "ahqaf",
  47: "muhamad mohamad",
  48: "fath",
  49: "hujurat hujraat hujrat",
  50: "qaf",
  51: "dhariyat zariyat thariyat dhariat",
  52: "tur toor",
  53: "najm",
  54: "qamar",
  55: "rahman rehman",
  56: "waqia waqiah waqiyah waqi",
  57: "hadid hadeed",
  58: "mujadila mujadilah mujadala mujadalah",
  59: "hashr",
  60: "mumtahana mumtahina mumtahanah mumtahinah",
  61: "saf",
  62: "jumua jumuah juma",
  63: "munafiqun munafiqoon munafiqeen",
  64: "taghabun",
  65: "talaq",
  66: "tahrim tahreem",
  67: "mulk",
  68: "qalam",
  69: "haqa haqqah",
  70: "maarij marij maariij",
  71: "nuh nooh",
  72: "jin jinn",
  73: "muzamil muzzammil muzammil",
  74: "mudathir muddathir mudathhir mudaththir mudatsir muddassir mudasir",
  75: "qiyama qiyamah qiyaama qiama",
  76: "insan dahr",
  77: "mursalat",
  78: "naba",
  79: "naziat nazi'at naziaat",
  80: "abasa",
  81: "takwir takweer takawir",
  82: "infitar infithar infatir",
  83: "mutafifin mutaffifeen mutafifeen",
  84: "inshiqaq inshiqaaq",
  85: "buruj burooj",
  86: "tariq",
  87: "ala alaa",
  88: "ghashiya ghashiyah gashiya",
  89: "fajr",
  90: "balad",
  91: "shams",
  92: "layl lail",
  93: "duha dhuha duhaa",
  94: "sharh inshirah shrah inshira",
  95: "tin teen",
  96: "alaq",
  97: "qadr",
  98: "bayina bayyinah bayinah baiyinah",
  99: "zalzala zalzalah zilzal zilzala",
  100: "adiyat adiyaat",
  101: "qaria qariah",
  102: "takathur takasur takaathur",
  103: "asr",
  104: "humaza humazah",
  105: "fil feel fiil",
  106: "quraysh quraish qureysh quresh",
  107: "maun maaun",
  108: "kawthar kauthar kausar kawsar kuthar kusar",
  109: "kafirun kafiroon kaafiroon",
  110: "nasr",
  111: "masad lahab",
  112: "ikhlas",
  113: "falaq falak",
  114: "nas",
};

/** Letters only, with long vowels and doubled letters written one way. */
function surahKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/ee|ii/g, "i")
    .replace(/oo|ou/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/h$/, "");
}

const ARTICLE = /^\s*(?:al|an|as|ash|at|ath|ar|az|adh|ad|el|u[lnrstdz]|ush)[\s\-']+/i;
const ATTACHED_ARTICLE = /^al(?=[a-z]{3})/i;

const NUMBERS = new Map<string, number>();
for (const { number, nameSimple } of SURAHS) {
  for (const spelling of [nameSimple.replace(ARTICLE, ""), ...SPELLINGS[number].split(" ")]) {
    NUMBERS.set(surahKey(spelling), number);
  }
}

export function surahNumber(name: string): number | null {
  const readings = [name, name.replace(ARTICLE, ""), name.trim().replace(ATTACHED_ARTICLE, "")];
  return readings.map((reading) => NUMBERS.get(surahKey(reading))).find(Boolean) ?? null;
}

export function ayahCount(surah: number): number {
  return SURAHS[surah - 1].versesCount;
}
