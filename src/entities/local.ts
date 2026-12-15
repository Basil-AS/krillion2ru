import type { TranslationResult } from "../core/game-state";
import type { Category } from "../i18n/questions";

export type EntityRecord = Readonly<{
  category: Exclude<Category, "general">;
  ru: string;
  en: string;
  year?: number;
  source: string;
}>;

// Independent factual title/language index, not a game answer bank. Sources
// are public entity references, without rarity, score or acceptance data.
const SEEDS: readonly EntityRecord[] = [
  { category: "film", ru: "Храбрая сердцем", en: "Brave", year: 2012, source: "https://movies.disney.com/brave" },
  { category: "film", ru: "Унесённые призраками", en: "Spirited Away", year: 2001, source: "https://www.wikidata.org/wiki/Q155653" },
  { category: "film", ru: "В джазе только девушки", en: "Some Like It Hot", year: 1959, source: "https://www.wikidata.org/wiki/Q190086" },
  { category: "film", ru: "Крепкий орешек", en: "Die Hard", year: 1988, source: "https://www.wikidata.org/wiki/Q105598" },
  { category: "film", ru: "Крепкий орешек", en: "Tough Nut", year: 1968, source: "https://www.wikidata.org/wiki/Q1965342" },
  { category: "country", ru: "Франция", en: "France", source: "https://www.wikidata.org/wiki/Q142" },
  { category: "country", ru: "Германия", en: "Germany", source: "https://www.wikidata.org/wiki/Q183" },
  { category: "country", ru: "Италия", en: "Italy", source: "https://www.wikidata.org/wiki/Q38" },
  { category: "language", ru: "французский", en: "French", source: "https://www.wikidata.org/wiki/Q150" },
  { category: "language", ru: "английский", en: "English", source: "https://www.wikidata.org/wiki/Q1860" },
  { category: "language", ru: "русский", en: "Russian", source: "https://www.wikidata.org/wiki/Q7737" },
  { category: "animal", ru: "тигр", en: "Tiger", source: "https://www.wikidata.org/wiki/Q19939" },
  { category: "animal", ru: "зебра", en: "Zebra", source: "https://www.wikidata.org/wiki/Q3278" },
];

function normalize(value: string): string {
  return value.normalize("NFC").trim().toLowerCase().replace(/ё/gu, "е").replace(/\s+/gu, " ");
}

export class LocalEntityIndex {
  private readonly entries = new Map<string, EntityRecord[]>();

  constructor(records: readonly EntityRecord[]) {
    for (const record of records) {
      const key = record.category + ":" + normalize(record.ru);
      const candidates = this.entries.get(key) ?? [];
      candidates.push({ ...record });
      this.entries.set(key, candidates);
    }
  }

  resolve(draft: string, category: Category): TranslationResult {
    if (typeof draft !== "string" || draft.length > 1024 || category === "general") {
      return { kind: "unavailable" };
    }
    let label = normalize(draft);
    let year: number | undefined;
    if (category === "film") {
      const suffix = /^(.*?)(?: \((\d{4})\)| (\d{4}))$/.exec(label);
      if (suffix?.[1]) {
        label = suffix[1];
        year = Number(suffix[2] ?? suffix[3]);
      }
    } else if (category === "language") {
      label = label.replace(/ язык$/u, "");
    }
    const records = (this.entries.get(category + ":" + label) ?? [])
      .filter((record) => year === undefined || record.year === year);
    if (records.length > 1) return { kind: "ambiguous" };
    const record = records[0];
    if (!record) return { kind: "unavailable" };
    // Retain a year explicitly supplied by the user; native acceptance
    // remains entirely up to the game's normal submission mechanism.
    return { kind: "ready", equivalent: year === undefined ? record.en : record.en + " (" + year + ")" };
  }
}

const index = new LocalEntityIndex(SEEDS);

export function resolveLocalAnswer(draft: string, category: Category): TranslationResult {
  return index.resolve(draft, category);
}
