// Conservative, independently authored templates. An unknown restriction
// must never disappear because only part of a question was translated.
export type Category = "film" | "country" | "language" | "animal" | "general";
export type QuestionTranslation = Readonly<{ text: string; category: Category }>;

const SIMPLE = new Map<string, QuestionTranslation>([
  ["name a movie", { text: "Назовите фильм", category: "film" }],
  ["name a film", { text: "Назовите фильм", category: "film" }],
  ["name an animated movie", { text: "Назовите анимационный фильм", category: "film" }],
  ["name a movie starring a woman", { text: "Назовите фильм с женщиной в главной роли", category: "film" }],
  ["name a movie where the main character is female", { text: "Назовите фильм, в котором главный персонаж — женщина", category: "film" }],
  ["name a country", { text: "Назовите страну", category: "country" }],
  ["name a european country", { text: "Назовите европейскую страну", category: "country" }],
  ["name a language", { text: "Назовите язык", category: "language" }],
  ["name a spoken language", { text: "Назовите разговорный язык", category: "language" }],
  ["name an animal", { text: "Назовите животное", category: "animal" }],
  ["name an animal with stripes", { text: "Назовите животное с полосами", category: "animal" }],
  ["name an animal with spots or stripes", { text: "Назовите животное с пятнами или полосами", category: "animal" }],
  ["name a fruit", { text: "Назовите фрукт", category: "general" }],
  ["name a vegetable", { text: "Назовите овощ", category: "general" }],
  ["name a musical instrument", { text: "Назовите музыкальный инструмент", category: "general" }],
  ["name something that floats", { text: "Назовите то, что держится на плаву", category: "general" }],
  ["name a landlocked country", { text: "Назовите страну без выхода к морю", category: "country" }],
  ["name an island country", { text: "Назовите островное государство", category: "country" }],
  ["name a country in south america", { text: "Назовите страну в Южной Америке", category: "country" }],
  ["name a language spoken in africa", { text: "Назовите язык, на котором говорят в Африке", category: "language" }],
  ["name an extinct animal", { text: "Назовите вымершее животное", category: "animal" }],
  ["name an animal that lives underground", { text: "Назовите животное, которое живёт под землёй", category: "animal" }],
  ["name a silent film", { text: "Назовите немой фильм", category: "film" }],
  ["name a film released before 1980", { text: "Назовите фильм, выпущенный до 1980 года", category: "film" }],
  ["name a non-fiction book", { text: "Назовите нехудожественную книгу", category: "general" }],
  ["name something you can recycle", { text: "Назовите то, что можно сдать на переработку", category: "general" }],
]);

export function translateQuestion(source: string): QuestionTranslation | null {
  if (typeof source !== "string" || source.length > 4096) return null;
  const normalized = source.trim().replace(/\s+/gu, " ").toLowerCase();
  const punctuation = /[.?!]$/.exec(normalized)?.[0] ?? "";
  const stem = punctuation ? normalized.slice(0, -1) : normalized;
  const exact = SIMPLE.get(stem);
  if (exact) return { text: exact.text + punctuation, category: exact.category };
  const votes = /^(.*?) \((\d{1,3}(?:,\d{3})+|\d{1,9})\+ imdb votes\)$/.exec(stem);
  if (!votes) return null;
  const base = SIMPLE.get(votes[1] ?? "");
  if (base?.category !== "film" || !votes[2]) return null;
  return { text: `${base.text} (не менее ${votes[2]} голосов на IMDb)${punctuation}`, category: "film" };
}
