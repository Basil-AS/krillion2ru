export const ANSWER_MODES = ["auto", "translate", "transliterate", "original"] as const;
export type AnswerMode = typeof ANSWER_MODES[number];
export const ANSWER_MODE_LABELS: Record<AnswerMode, string> = {
  auto: "Авто", translate: "Перевод", transliterate: "Транслит", original: "Оригинал",
};
export const ONLINE_PROVIDERS = ["google", "mymemory", "deepl", "yandex", "libretranslate"] as const;
export type OnlineProvider = typeof ONLINE_PROVIDERS[number];
export type ProviderStrategy = "fallback" | "compare";
export type SelectionPolicy = "auto" | "manual";
export const DEFAULT_HOTKEYS = Object.freeze({
  mode: "Alt+Shift+T", previous: "Alt+ArrowUp", next: "Alt+ArrowDown",
  insert: "Alt+Enter", original: "Alt+Shift+O",
});
export type Hotkeys = Record<keyof typeof DEFAULT_HOTKEYS, string>;
export function readHotkeys(raw: unknown): Hotkeys {
  const values = { ...DEFAULT_HOTKEYS } as Hotkeys;
  if (!raw || typeof raw !== "object") return values;
  const source = raw as Record<string, unknown>;
  for (const key of Object.keys(DEFAULT_HOTKEYS) as (keyof Hotkeys)[]) {
    const value = source[key];
    if (typeof value === "string" && /^(?:Alt\+Shift\+[A-Z]|Alt\+(?:ArrowUp|ArrowDown|Enter|[A-Z]))$/.test(value)) values[key] = value;
  }
  return new Set(Object.values(values)).size === Object.keys(values).length ? values : { ...DEFAULT_HOTKEYS };
}
export function matchesHotkey(event: Pick<KeyboardEvent, "key" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey"> & { code?: string }, binding: string): boolean {
  if (!event.altKey || event.ctrlKey || event.metaKey) return false;
  // Physical letter keys keep the shortcut usable with Cyrillic layouts and macOS Option.
  const key = event.code && /^Key[A-Z]$/.test(event.code) && /[A-Z]$/.test(binding)
    ? event.code.slice(3) : event.key.length === 1 ? event.key.toUpperCase() : event.key;
  return `Alt+${event.shiftKey ? "Shift+" : ""}${key}` === binding;
}
export function readCompareProviders(value: unknown): OnlineProvider[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is OnlineProvider => ONLINE_PROVIDERS.includes(id)))].slice(0, 2) : [];
}
// Readable ASCII transliteration, intentionally not a legal/document standard.
const LETTERS: Record<string, string> = {
  а:"a", б:"b", в:"v", г:"g", д:"d", е:"e", ё:"yo", ж:"zh", з:"z", и:"i",
  й:"y", к:"k", л:"l", м:"m", н:"n", о:"o", п:"p", р:"r", с:"s", т:"t",
  у:"u", ф:"f", х:"kh", ц:"ts", ч:"ch", ш:"sh", щ:"shch", ъ:"", ы:"y", ь:"",
  э:"e", ю:"yu", я:"ya", і:"i", ї:"yi", є:"ye", ґ:"g", ў:"u",
};
export function transliterate(value: string): string {
  return value.normalize("NFC").replace(/[А-Яа-яЁёІіЇїЄєҐґЎў]+/gu, (word) => {
    const uppercase = word.length > 1 && word === word.toUpperCase();
    return [...word].map((letter) => {
      const replacement = LETTERS[letter.toLowerCase()] ?? letter;
      return uppercase ? replacement.toUpperCase() : letter === letter.toUpperCase()
        ? replacement.charAt(0).toUpperCase() + replacement.slice(1) : replacement;
    }).join("");
  });
}
