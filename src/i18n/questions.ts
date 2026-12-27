// Conservative, independently authored templates. An unknown restriction
// must never disappear because only part of a question was translated.
export type Category =
  | "film"
  | "book"
  | "music"
  | "game"
  | "country"
  | "city"
  | "geography"
  | "language"
  | "animal"
  | "food"
  | "science"
  | "sport"
  | "person"
  | "wordplay"
  | "general";

export type QuestionTranslation = Readonly<{
  text: string;
  category: Category;
  wordplay?: true;
}>;

const SIMPLE = new Map<string, QuestionTranslation>([
  // Films & TV
  ["name a movie", { text: "Назовите фильм", category: "film" }],
  ["name a film", { text: "Назовите фильм", category: "film" }],
  ["name an animated movie", { text: "Назовите анимационный фильм", category: "film" }],
  ["name an animated film", { text: "Назовите анимационный фильм", category: "film" }],
  ["name a movie starring a woman", { text: "Назовите фильм с женщиной в главной роли", category: "film" }],
  ["name a movie where the main character is female", { text: "Назовите фильм, в котором главный персонаж — женщина", category: "film" }],
  ["name a silent film", { text: "Назовите немой фильм", category: "film" }],
  ["name a film released before 1980", { text: "Назовите фильм, выпущенный до 1980 года", category: "film" }],
  ["name a horror movie", { text: "Назовите фильм ужасов", category: "film" }],
  ["name a sci-fi movie", { text: "Назовите научно-фантастический фильм", category: "film" }],
  ["name a science fiction movie", { text: "Назовите научно-фантастический фильм", category: "film" }],
  ["name a comedy movie", { text: "Назовите комедийный фильм", category: "film" }],
  ["name an action movie", { text: "Назовите боевик", category: "film" }],
  ["name a thriller movie", { text: "Назовите триллер", category: "film" }],
  ["name a fantasy movie", { text: "Назовите фэнтези-фильм", category: "film" }],
  ["name a documentary film", { text: "Назовите документальный фильм", category: "film" }],
  ["name a movie set in space", { text: "Назовите фильм, действие которого происходит в космосе", category: "film" }],
  ["name a movie set in new york", { text: "Назовите фильм, действие которого происходит в Нью-Йорке", category: "film" }],
  ["name a movie directed by a woman", { text: "Назовите фильм, снятый женщиной-режиссёром", category: "film" }],
  ["name a movie that won best picture", { text: "Назовите фильм, получивший «Оскар» за лучший фильм", category: "film" }],
  ["name a disney movie", { text: "Назовите фильм Disney", category: "film" }],
  ["name a pixar movie", { text: "Назовите мультфильм Pixar", category: "film" }],
  ["name a studio ghibli film", { text: "Назовите фильм студии Ghibli", category: "film" }],
  ["name a superhero movie", { text: "Назовите супергеройский фильм", category: "film" }],
  ["name a movie sequel", { text: "Назовите сиквел фильма", category: "film" }],
  ["name a black and white film", { text: "Назовите чёрно-белый фильм", category: "film" }],
  ["name a christmas film", { text: "Назовите рождественский фильм", category: "film" }],
  ["name a christmas movie", { text: "Назовите рождественский фильм", category: "film" }],
  ["name a holiday movie", { text: "Назовите праздничный фильм", category: "film" }],
  ["name a holiday film", { text: "Назовите праздничный фильм", category: "film" }],
  ["name a romantic comedy", { text: "Назовите романтическую комедию", category: "film" }],
  ["name a musical film", { text: "Назовите музыкальный фильм", category: "film" }],
  ["name a tv show", { text: "Назовите сериал", category: "film" }],
  ["name a sitcom", { text: "Назовите ситком", category: "film" }],
  ["name a cartoon", { text: "Назовите мультфильм", category: "film" }],
  ["name a noodle dish", { text: "Назовите блюдо с лапшой", category: "food" }],
  ["name a pasta dish", { text: "Назовите блюдо с пастой", category: "food" }],
  ["name a breakfast food", { text: "Назовите блюдо на завтрак", category: "food" }],
  ["name a soup", { text: "Назовите суп", category: "food" }],
  ["name a pizza topping", { text: "Назовите начинку для пиццы", category: "food" }],
  ["name a dessert", { text: "Назовите десерт", category: "food" }],
  ["name a fruit", { text: "Назовите фрукт", category: "food" }],
  ["name a vegetable", { text: "Назовите овощ", category: "food" }],
  ["name a cocktail", { text: "Назовите коктейль", category: "food" }],
  ["name a dog breed", { text: "Назовите породу собак", category: "animal" }],
  ["name a cat breed", { text: "Назовите породу кошек", category: "animal" }],
  ["name a car brand", { text: "Назовите марку автомобиля", category: "general" }],
  ["name a board game", { text: "Назовите настольную игру", category: "game" }],
  ["name a card game", { text: "Назовите карточную игру", category: "game" }],
  ["name a fairy tale", { text: "Назовите сказку", category: "book" }],
  ["name a superhero", { text: "Назовите супергероя", category: "general" }],

  // Books
  ["name a book", { text: "Назовите книгу", category: "book" }],
  ["name a novel", { text: "Назовите роман", category: "book" }],
  ["name a classic novel", { text: "Назовите классический роман", category: "book" }],
  ["name a fantasy book", { text: "Назовите книгу в жанре фэнтези", category: "book" }],
  ["name a sci-fi book", { text: "Назовите научно-фантастическую книгу", category: "book" }],
  ["name a dystopian novel", { text: "Назовите роман-антиутопию", category: "book" }],
  ["name a children's book", { text: "Назовите детскую книгу", category: "book" }],
  ["name a book made into a movie", { text: "Назовите книгу, по которой сняли фильм", category: "book" }],
  ["name a non-fiction book", { text: "Назовите нехудожественную книгу", category: "general" }],

  // Music
  ["name a band", { text: "Назовите музыкальную группу", category: "music" }],
  ["name a rock band", { text: "Назовите рок-группу", category: "music" }],
  ["name a pop singer", { text: "Назовите поп-исполнителя", category: "music" }],
  ["name a classical composer", { text: "Назовите классического композитора", category: "music" }],
  ["name a musical genre", { text: "Назовите музыкальный жанр", category: "music" }],
  ["name a musical instrument", { text: "Назовите музыкальный инструмент", category: "general" }],

  // Games
  ["name a video game", { text: "Назовите видеоигру", category: "game" }],
  ["name a board game", { text: "Назовите настольную игру", category: "game" }],
  ["name a card game", { text: "Назовите карточную игру", category: "game" }],
  ["name an rpg video game", { text: "Назовите ролевую видеоигру (RPG)", category: "game" }],
  ["name a nintendo game", { text: "Назовите игру Nintendo", category: "game" }],

  // Countries, Cities & Geography
  ["name a country", { text: "Назовите страну", category: "country" }],
  ["name a european country", { text: "Назовите европейскую страну", category: "country" }],
  ["name an asian country", { text: "Назовите азиатскую страну", category: "country" }],
  ["name an african country", { text: "Назовите африканскую страну", category: "country" }],
  ["name a country in south america", { text: "Назовите страну в Южной Америке", category: "country" }],
  ["name a country in north america", { text: "Назовите страну в Северной Америке", category: "country" }],
  ["name a landlocked country", { text: "Назовите страну без выхода к морю", category: "country" }],
  ["name an island country", { text: "Назовите островное государство", category: "country" }],
  ["name a country that borders france", { text: "Назовите страну, граничащую с Францией", category: "country" }],
  ["name a country in the european union", { text: "Назовите страну Европейского союза", category: "country" }],
  ["name a capital city", { text: "Назовите столицу", category: "city" }],
  ["name a european capital", { text: "Назовите европейскую столицу", category: "city" }],
  ["name a city in japan", { text: "Назовите город в Японии", category: "city" }],
  ["name a city in italy", { text: "Назовите город в Италии", category: "city" }],
  ["name a river", { text: "Назовите реку", category: "geography" }],
  ["name a mountain", { text: "Назовите гору", category: "geography" }],
  ["name a desert", { text: "Назовите пустыню", category: "geography" }],
  ["name an ocean or sea", { text: "Назовите океан или море", category: "geography" }],
  ["name a u.s. state", { text: "Назовите штат США", category: "geography" }],
  ["name a us state", { text: "Назовите штат США", category: "geography" }],

  // Languages
  ["name a language", { text: "Назовите язык", category: "language" }],
  ["name a spoken language", { text: "Назовите разговорный язык", category: "language" }],
  ["name a romance language", { text: "Назовите романский язык", category: "language" }],
  ["name a slavic language", { text: "Назовите славянский язык", category: "language" }],
  ["name a language spoken in africa", { text: "Назовите язык, на котором говорят в Африке", category: "language" }],
  ["name a language spoken in asia", { text: "Назовите язык, на котором говорят в Азии", category: "language" }],
  ["name a programming language", { text: "Назовите язык программирования", category: "science" }],

  // Animals
  ["name an animal", { text: "Назовите животное", category: "animal" }],
  ["name a mammal", { text: "Назовите млекопитающее", category: "animal" }],
  ["name a bird", { text: "Назовите птицу", category: "animal" }],
  ["name a reptile", { text: "Назовите рептилию", category: "animal" }],
  ["name an insect", { text: "Назовите насекомое", category: "animal" }],
  ["name a sea creature", { text: "Назовите морское существо", category: "animal" }],
  ["name an animal with stripes", { text: "Назовите животное с полосами", category: "animal" }],
  ["name an animal with spots or stripes", { text: "Назовите животное с пятнами или полосами", category: "animal" }],
  ["name an extinct animal", { text: "Назовите вымершее животное", category: "animal" }],
  ["name an animal that lives underground", { text: "Назовите животное, которое живёт под землёй", category: "animal" }],
  ["name a nocturnal animal", { text: "Назовите ночное животное", category: "animal" }],
  ["name a flightless bird", { text: "Назовите нелетающую птицу", category: "animal" }],
  ["name a venomous animal", { text: "Назовите ядовитое животное", category: "animal" }],

  // Food, Science, Sport, People, General
  ["name a fruit", { text: "Назовите фрукт", category: "food" }],
  ["name a vegetable", { text: "Назовите овощ", category: "food" }],
  ["name a type of cheese", { text: "Назовите сорт сыра", category: "food" }],
  ["name a spice or herb", { text: "Назовите специю или пряную траву", category: "food" }],
  ["name a dessert", { text: "Назовите десерт", category: "food" }],
  ["name a food you'd grate (kinds of cheese count once)", { text: "Назовите продукт, который натирают на тёрке (все виды сыра считаются одним ответом)", category: "food" }],
  ["name a food you would grate (kinds of cheese count once)", { text: "Назовите продукт, который натирают на тёрке (все виды сыра считаются одним ответом)", category: "food" }],
  ["name a type of engineering", { text: "Назовите направление инженерного дела", category: "science" }],
  ["name a branch of engineering", { text: "Назовите направление инженерного дела", category: "science" }],
  ["name a field of engineering", { text: "Назовите направление инженерного дела", category: "science" }],
  ["name an engineering discipline", { text: "Назовите направление инженерного дела", category: "science" }],
  ["name a chemical element", { text: "Назовите химический элемент", category: "science" }],
  ["name a planet", { text: "Назовите планету", category: "science" }],
  ["name a planet in the solar system", { text: "Назовите планету Солнечной системы", category: "science" }],
  ["name a noble gas", { text: "Назовите благородный газ", category: "science" }],
  ["name a sport", { text: "Назовите вид спорта", category: "sport" }],
  ["name an olympic sport", { text: "Назовите олимпийский вид спорта", category: "sport" }],
  ["name a team sport", { text: "Назовите командный вид спорта", category: "sport" }],
  ["name a winter sport", { text: "Назовите зимний вид спорта", category: "sport" }],
  ["name a scientist", { text: "Назовите учёного", category: "person" }],
  ["name a famous painter", { text: "Назовите известного художника", category: "person" }],
  ["name a historical figure", { text: "Назовите историческую личность", category: "person" }],
  ["name something that floats", { text: "Назовите то, что держится на плаву", category: "general" }],
  ["name something you can recycle", { text: "Назовите то, что можно сдать на переработку", category: "general" }],
  ["name something found in a kitchen", { text: "Назовите предмет, который можно найти на кухне", category: "general" }],
  ["name something cold", { text: "Назовите что-нибудь холодное", category: "general" }],
  ["name something round", { text: "Назовите что-нибудь круглое", category: "general" }],
]);

const YEAR_BEFORE = /^(name (?:a|an) (?:movie|film)) released before (\d{4})$/;
const YEAR_AFTER = /^(name (?:a|an) (?:movie|film)) released after (\d{4})$/;
const YEAR_DECADE = /^(name (?:a|an) (?:movie|film)) from the (\d{4})s$/;
const YEAR_RANGE = /^(name (?:a|an) (?:movie|film)) released between (\d{4}) and (\d{4})$/;
const IMDB_VOTES = /^(.*?) \((\d{1,3}(?:,\d{3})+|\d{1,9})\+ imdb votes\)$/;

// Explicit English-language wordplay constraints: keep the English letter/suffix
// requirement crystal clear and never transliterate Latin letters or endings (-ing, -ed, etc.).
const WORD_STARTS =
  /^name an?(?: english)? word (?:starting|beginning|that starts|that begins) with(?: the letters?)? ["'«»“”„‟‘’`]?(-?[a-z]{1,8}-?)["'«»“”„‟‘’`]?$/i;
const WORD_ENDS =
  /^name an?(?: english)? word (?:ending|that ends) (?:in|with)(?: the(?: letters?| suffix))? ["'«»“”„‟‘’`]?(-?[a-z]{1,8}-?)["'«»“”„‟‘’`]?$/i;
const WORD_CONTAINS =
  /^name an?(?: english)? word (?:containing|that contains|with)(?: the(?: letters?))? ["'«»“”„‟‘’`]?(-?[a-z]{1,8}-?)["'«»“”„‟‘’`]?$/i;
const WORD_WITHOUT =
  /^name an?(?: english)? word (?:without|that does not contain|not containing)(?: the letters?)? ["'«»“”„‟‘’`]?([a-z]{1,4})["'«»“”„‟‘’`]?$/i;
const WORD_LENGTH = /^name an? (\d{1,2})-letter(?: english)? word$/i;

// Preserve both the English suffix and the supplied example in nationality prompts.
const NATIONALITY_ENDS =
  /^name a(?: (present[- ]day|modern|current))? nationality (?:that ends|ending|whose name ends) (?:in|with)( the suffix)? (["'«»“”„‟‘’`])?(-?[a-z]{1,12})(["'«»“”„‟‘’`])?(?: \((?:like|e\.g\.,?|for example,) ([a-z]+(?:[ -][a-z]+){0,3})\))?$/i;

function translateNationalitySuffix(source: string, punctuation: string): QuestionTranslation | null {
  const match = NATIONALITY_ENDS.exec(source);
  if (!match) return null;
  const suffix = match[4];
  if (!suffix || Boolean(match[3]) !== Boolean(match[5])) return null;
  if (!suffix.startsWith("-") && !match[2] && !match[3]) return null;
  const qualifier = match[1] ? "современную " : "";
  const example = match[6] ? ` (например, ${match[6]})` : "";
  return {
    text: `Назовите ${qualifier}национальность, английское название которой оканчивается на «${suffix}»${example}${punctuation}`,
    category: "language",
    wordplay: true,
  };
}


// Names of known entity types have a different grammatical subject than English words.
// Match the complete explicit name constraint; never interpret an unquoted ordinary
// multi-letter word (such as "vowel") as a literal unless the question says letters.
const ENTITY_NAME_CONSTRAINT =
  /^name an? ([a-z]+(?: [a-z]+){0,3}) whose name (starts with|begins with|ends with|ends in|contains)( the letters?)? (["'«»“”„‟‘’`])?([a-z]{1,12})(["'«»“”„‟‘’`])?$/i;

const ENTITY_NAME_FORMS = new Map<string, Readonly<{ noun: string; relative: "которого" | "которой"; category: Category }>>([
  ["animal", { noun: "животное", relative: "которого", category: "animal" }],
  ["bird", { noun: "птицу", relative: "которой", category: "animal" }],
  ["fish", { noun: "рыбу", relative: "которой", category: "animal" }],
  ["country", { noun: "страну", relative: "которой", category: "country" }],
  ["city", { noun: "город", relative: "которого", category: "city" }],
  ["capital city", { noun: "столицу", relative: "которой", category: "city" }],
  ["river", { noun: "реку", relative: "которой", category: "geography" }],
  ["mountain", { noun: "гору", relative: "которой", category: "geography" }],
  ["movie", { noun: "фильм", relative: "которого", category: "film" }],
  ["film", { noun: "фильм", relative: "которого", category: "film" }],
  ["book", { noun: "книгу", relative: "которой", category: "book" }],
  ["song", { noun: "песню", relative: "которой", category: "music" }],
  ["band", { noun: "музыкальную группу", relative: "которой", category: "music" }],
  ["video game", { noun: "видеоигру", relative: "которой", category: "game" }],
  ["language", { noun: "язык", relative: "которого", category: "language" }],
  ["fruit", { noun: "фрукт", relative: "которого", category: "food" }],
  ["vegetable", { noun: "овощ", relative: "которого", category: "food" }],
  ["chemical element", { noun: "химический элемент", relative: "которого", category: "science" }],
  ["planet", { noun: "планету", relative: "которой", category: "science" }],
  ["sport", { noun: "вид спорта", relative: "которого", category: "sport" }],
]);

function translateEntityNameConstraint(source: string, punctuation: string): QuestionTranslation | null {
  const match = ENTITY_NAME_CONSTRAINT.exec(source);
  if (!match) return null;
  const noun = match[1];
  const operation = match[2]?.toLowerCase();
  const literal = match[5];
  if (!noun || !operation || !literal || Boolean(match[4]) !== Boolean(match[6])) return null;
  if (literal.length > 1 && !match[3] && !match[4]) return null;
  const form = ENTITY_NAME_FORMS.get(noun.toLowerCase());
  if (!form) return null;
  const token = literal.length === 1 ? `букву «${literal}»` : `«${literal}»`;
  const constraint = operation === "contains"
    ? `содержит ${token}`
    : operation.startsWith("ends")
      ? `оканчивается на ${token}`
      : `начинается на ${token}`;
  return {
    text: `Назовите ${form.noun}, название ${form.relative} ${constraint}${punctuation}`,
    category: form.category,
    wordplay: true,
  };
}


function translateFilmStem(stem: string): QuestionTranslation | null {
  const direct = SIMPLE.get(stem);
  if (direct) return direct;
  let match = YEAR_BEFORE.exec(stem);
  if (match?.[2]) return { text: `Назовите фильм, выпущенный до ${match[2]} года`, category: "film" };
  match = YEAR_AFTER.exec(stem);
  if (match?.[2]) return { text: `Назовите фильм, выпущенный после ${match[2]} года`, category: "film" };
  match = YEAR_DECADE.exec(stem);
  if (match?.[2]) return { text: `Назовите фильм ${match[2]}-х годов`, category: "film" };
  match = YEAR_RANGE.exec(stem);
  if (match?.[2] && match[3]) {
    return { text: `Назовите фильм, выпущенный между ${match[2]} и ${match[3]} годами`, category: "film" };
  }
  return null;
}

export function translateQuestion(source: string): QuestionTranslation | null {
  if (typeof source !== "string" || source.length > 4096) return null;
  const trimmed = source.trim().replace(/\s+/gu, " ");
  const normalized = trimmed.toLowerCase().replace(/’/gu, "'");
  if (!normalized) return null;
  const punctuation = /[.?!]$/.exec(normalized)?.[0] ?? "";
  const stem = punctuation ? normalized.slice(0, -1) : normalized;
  const rawStem = punctuation ? trimmed.slice(0, -1) : trimmed;

  const exact = SIMPLE.get(stem);
  if (exact) return { text: exact.text + punctuation, category: exact.category };

  const film = translateFilmStem(stem);
  if (film) return { text: film.text + punctuation, category: film.category };

  const votes = IMDB_VOTES.exec(stem);
  if (votes?.[1] && votes[2]) {
    const base = translateFilmStem(votes[1]);
    if (base?.category === "film") {
      return { text: `${base.text} (не менее ${votes[2]} голосов на IMDb)${punctuation}`, category: "film" };
    }
    return null;
  }

  const nationality = translateNationalitySuffix(rawStem, punctuation);
  if (nationality) return nationality;

  const entityName = translateEntityNameConstraint(rawStem, punctuation);
  if (entityName) return entityName;

  let wordMatch = WORD_STARTS.exec(rawStem);
  if (wordMatch?.[1]) {
    return {
      text: `Назовите английское слово, начинающееся на «${wordMatch[1]}»${punctuation}`,
      category: "wordplay",
      wordplay: true,
    };
  }
  wordMatch = WORD_ENDS.exec(rawStem);
  if (wordMatch?.[1]) {
    return {
      text: `Назовите английское слово, оканчивающееся на «${wordMatch[1]}»${punctuation}`,
      category: "wordplay",
      wordplay: true,
    };
  }
  wordMatch = WORD_CONTAINS.exec(rawStem);
  if (wordMatch?.[1]) {
    return {
      text: `Назовите английское слово, содержащее «${wordMatch[1]}»${punctuation}`,
      category: "wordplay",
      wordplay: true,
    };
  }
  wordMatch = WORD_WITHOUT.exec(rawStem);
  if (wordMatch?.[1]) {
    return {
      text: wordMatch[1].length === 1
        ? `Назовите английское слово без буквы «${wordMatch[1]}»${punctuation}`
        : `Назовите английское слово, не содержащее «${wordMatch[1]}»${punctuation}`,
      category: "wordplay",
      wordplay: true,
    };
  }
  wordMatch = WORD_LENGTH.exec(rawStem);
  if (wordMatch?.[1]) {
    return {
      text: `Назовите английское слово из ${wordMatch[1]} букв${punctuation}`,
      category: "wordplay",
      wordplay: true,
    };
  }

  return null;
}
