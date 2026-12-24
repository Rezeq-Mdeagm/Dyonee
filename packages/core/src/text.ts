/** Arabic (٠١٢) and Persian (۰۱۲) digits as 0-9, which is what phone links, dates and the database need. */
export function latinDigits(s: string): string {
  return s
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

/** The same for a whole number: also ٬ and ٫, the Arabic thousands and decimal signs. "١٬٢٣٤٫٥" is "1,234.5". */
export const latinNumbers = (s: string) => latinDigits(s).replace(/\u066C/g, ",").replace(/\u066B/g, ".");

/**
 * A text the way people search for it: "احمد" finds "أحمد", "فاطمه" finds "فاطمة", "zoe" finds "Zoë".
 * Leaves out vowel marks and the letter stretcher, and treats the letters people swap when typing fast as one.
 */
export function foldText(s: string): string {
  return latinDigits(s)
    .normalize("NFKD") // splits letters from their marks: أ is ا + a hamza mark
    .replace(/[\u0300-\u036f\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u0640\u200c-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .toLowerCase()
    .replace(/[\u0671-\u0673]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ک/g, "ك")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether every word of the search is somewhere in the text, in any order: "علي محمد" finds "محمد أبو علي". */
export function matchesSearch(text: string, query: string): boolean {
  const t = foldText(text);
  return foldText(query).split(" ").every((word) => t.includes(word));
}

/** Two spellings of one name: same letters, ignoring case, marks and extra spaces. */
export const sameName = (a: string, b: string) => foldText(a) === foldText(b);

/** A new random id (UUID v4). Browsers only offer crypto.randomUUID on https, and React Native has none, hence the other two ways. */
export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * The key of one save. Tapping Save again after a lost connection sends the same key, and the database saves it once.
 * Changing anything in the form, or a finished save, starts a new key.
 */
export function onceKey() {
  let content = "";
  let key = "";
  return {
    for(...parts: unknown[]): string {
      const now = JSON.stringify(parts);
      if (!key || now !== content) { content = now; key = newId(); }
      return key;
    },
    done() { key = ""; content = ""; },
  };
}

/** Keeps a name, email or note in its own direction inside a line of another language, so an email doesn't turn an Arabic line around. */
export const isolate = (text: string) => `\u2068${text}\u2069`;
