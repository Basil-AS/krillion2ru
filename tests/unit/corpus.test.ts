import { describe, expect, it } from "vitest";
import {
  LOCAL_ENTITY_COUNT,
  lookupLocalRussianTitle,
  resolveLocalAnswer,
  resolveLocalCandidates,
} from "../../src/entities/local";
import { type Category, translateQuestion } from "../../src/i18n/questions";

// Stratified bilingual regression corpus (160+ cases across all entity categories,
// ambiguous collisions, year disambiguation, numeric/date/wordplay constraints,
// and unknown restriction rejection).
const ENTITY_CASES: readonly (readonly [string, Category, string])[] = [
  // Films (40)
  ["Храбрая сердцем", "film", "Brave"],
  ["Храброе сердце", "film", "Braveheart"],
  ["Унесённые призраками", "film", "Spirited Away"],
  ["Унесенные призраками", "film", "Spirited Away"],
  ["В джазе только девушки", "film", "Some Like It Hot"],
  ["Начало", "film", "Inception"],
  ["Побег из Шоушенка", "film", "The Shawshank Redemption"],
  ["Бойцовский клуб", "film", "Fight Club"],
  ["Криминальное чтиво", "film", "Pulp Fiction"],
  ["Мальчишник в Вегасе", "film", "The Hangover"],
  ["Челюсти", "film", "Jaws"],
  ["Головоломка", "film", "Inside Out"],
  ["Зверополис", "film", "Zootopia"],
  ["Король Лев", "film", "The Lion King"],
  ["Холодное сердце", "film", "Frozen"],
  ["Вверх", "film", "Up"],
  ["ВАЛЛ-И", "film", "WALL-E"],
  ["История игрушек", "film", "Toy Story"],
  ["Рататуй", "film", "Ratatouille"],
  ["Тайна Коко", "film", "Coco"],
  ["Ходячий замок", "film", "Howl's Moving Castle"],
  ["Мой сосед Тоторо", "film", "My Neighbor Totoro"],
  ["Принцесса Мононоке", "film", "Princess Mononoke"],
  ["Крёстный отец", "film", "The Godfather"],
  ["Тёмный рыцарь", "film", "The Dark Knight"],
  ["Матрица", "film", "The Matrix"],
  ["Интерстеллар", "film", "Interstellar"],
  ["Чужой", "film", "Alien"],
  ["Бегущий по лезвию", "film", "Blade Runner"],
  ["Назад в будущее", "film", "Back to the Future"],
  ["Парк юрского периода", "film", "Jurassic Park"],
  ["Титаник", "film", "Titanic"],
  ["Форрест Гамп", "film", "Forrest Gump"],
  ["Зелёная миля", "film", "The Green Mile"],
  ["Список Шиндлера", "film", "Schindler's List"],
  ["Молчание ягнят", "film", "The Silence of the Lambs"],
  ["Сияние", "film", "The Shining"],
  ["Психо", "film", "Psycho"],
  ["Паразиты", "film", "Parasite"],
  ["Всё везде и сразу", "film", "Everything Everywhere All at Once"],
  // Year-disambiguated films (8)
  ["Крепкий орешек (1988)", "film", "Die Hard (1988)"],
  ["Крепкий орешек 1968", "film", "Tough Nut (1968)"],
  ["Мстители (2012)", "film", "The Avengers (2012)"],
  ["Мстители 1998", "film", "The Avengers (1998)"],
  ["Дюна (2021)", "film", "Dune (2021)"],
  ["Дюна 1984", "film", "Dune (1984)"],
  ["Аватар (2009)", "film", "Avatar (2009)"],
  ["Аватар 1916", "film", "Avatar (1916)"],
  // Books (12)
  ["О дивный новый мир", "book", "Brave New World"],
  ["451 градус по Фаренгейту", "book", "Fahrenheit 451"],
  ["Убить пересмешника", "book", "To Kill a Mockingbird"],
  ["Великий Гэтсби", "book", "The Great Gatsby"],
  ["Над пропастью во ржи", "book", "The Catcher in the Rye"],
  ["Гордость и предубеждение", "book", "Pride and Prejudice"],
  ["Преступление и наказание", "book", "Crime and Punishment"],
  ["Война и мир", "book", "War and Peace"],
  ["Мастер и Маргарита", "book", "The Master and Margarita"],
  ["Маленький принц", "book", "The Little Prince"],
  ["Хоббит", "book", "The Hobbit"],
  ["Автостопом по галактике", "book", "The Hitchhiker's Guide to the Galaxy"],
  // Music (8)
  ["Битлз", "music", "The Beatles"],
  ["Квин", "music", "Queen"],
  ["Пинк Флойд", "music", "Pink Floyd"],
  ["Моцарт", "music", "Wolfgang Amadeus Mozart"],
  ["Бетховен", "music", "Ludwig van Beethoven"],
  ["Чайковский", "music", "Pyotr Ilyich Tchaikovsky"],
  ["джаз", "music", "Jazz"],
  ["классическая музыка", "music", "Classical music"],
  // Games (8)
  ["Ведьмак 3: Дикая Охота", "game", "The Witcher 3: Wild Hunt"],
  ["Майнкрафт", "game", "Minecraft"],
  ["Тетрис", "game", "Tetris"],
  ["Шахматы", "game", "Chess"],
  ["Монополия", "game", "Monopoly"],
  ["Колонизаторы", "game", "Catan"],
  ["Одни из нас", "game", "The Last of Us"],
  ["Портал 2", "game", "Portal 2"],
  // Countries (20)
  ["Франция", "country", "France"],
  ["Германия", "country", "Germany"],
  ["Италия", "country", "Italy"],
  ["Испания", "country", "Spain"],
  ["Швейцария", "country", "Switzerland"],
  ["Австрия", "country", "Austria"],
  ["Чехия", "country", "Czech Republic"],
  ["Исландия", "country", "Iceland"],
  ["Япония", "country", "Japan"],
  ["Китай", "country", "China"],
  ["Индия", "country", "India"],
  ["Вьетнам", "country", "Vietnam"],
  ["Бразилия", "country", "Brazil"],
  ["Аргентина", "country", "Argentina"],
  ["Боливия", "country", "Bolivia"],
  ["Парагвай", "country", "Paraguay"],
  ["Канада", "country", "Canada"],
  ["Египет", "country", "Egypt"],
  ["Эфиопия", "country", "Ethiopia"],
  ["Грузия", "country", "Georgia"],
  // Cities & Geography (14)
  ["Париж", "city", "Paris"],
  ["Токио", "city", "Tokyo"],
  ["Киото", "city", "Kyoto"],
  ["Венеция", "city", "Venice"],
  ["Прага", "city", "Prague"],
  ["Нью-Йорк", "city", "New York City"],
  ["Амазонка", "geography", "Amazon"],
  ["Нил", "geography", "Nile"],
  ["Эверест", "geography", "Mount Everest"],
  ["Сахара", "geography", "Sahara"],
  ["Тихий океан", "geography", "Pacific Ocean"],
  ["Средиземное море", "geography", "Mediterranean Sea"],
  ["Калифорния", "geography", "California"],
  ["Джорджия", "geography", "Georgia"],
  // Languages (10)
  ["французский", "language", "French"],
  ["французский язык", "language", "French"],
  ["английский", "language", "English"],
  ["испанский язык", "language", "Spanish"],
  ["немецкий", "language", "German"],
  ["японский", "language", "Japanese"],
  ["арабский", "language", "Arabic"],
  ["суахили", "language", "Swahili"],
  ["хинди", "language", "Hindi"],
  ["финский", "language", "Finnish"],
  // Animals (14)
  ["тигр", "animal", "Tiger"],
  ["зебра", "animal", "Zebra"],
  ["леопард", "animal", "Leopard"],
  ["крот", "animal", "Mole"],
  ["мамонт", "animal", "Mammoth"],
  ["додо", "animal", "Dodo"],
  ["пингвин", "animal", "Penguin"],
  ["страус", "animal", "Ostrich"],
  ["сова", "animal", "Owl"],
  ["летучая мышь", "animal", "Bat"],
  ["осьминог", "animal", "Octopus"],
  ["дельфин", "animal", "Dolphin"],
  ["кобра", "animal", "Cobra"],
  ["хамелеон", "animal", "Chameleon"],
  // Food, Science, Sport, People (16)
  ["яблоко", "food", "Apple"],
  ["гранат", "food", "Pomegranate"],
  ["пармезан", "food", "Parmesan"],
  ["тирамису", "food", "Tiramisu"],
  ["водород", "science", "Hydrogen"],
  ["гелий", "science", "Helium"],
  ["золото", "science", "Gold"],
  ["Юпитер", "science", "Jupiter"],
  ["Питон", "science", "Python"],
  ["футбол", "sport", "Football"],
  ["хоккей", "sport", "Ice hockey"],
  ["биатлон", "sport", "Biathlon"],
  ["Альберт Эйнштейн", "person", "Albert Einstein"],
  ["Мария Кюри", "person", "Marie Curie"],
  ["Алан Тьюринг", "person", "Alan Turing"],
  ["Леонардо да Винчи", "person", "Leonardo da Vinci"],
];

const QUESTION_CASES: readonly (readonly [string, string, Category, boolean?])[] = [
  ["Name a film released before 1995", "Назовите фильм, выпущенный до 1995 года", "film"],
  ["Name a movie released after 2010", "Назовите фильм, выпущенный после 2010 года", "film"],
  ["Name a movie from the 1990s", "Назовите фильм 1990-х годов", "film"],
  ["Name a film released between 1980 and 1990", "Назовите фильм, выпущенный между 1980 и 1990 годами", "film"],
  [
    "Name a movie from the 1980s (5,000+ IMDb votes)",
    "Назовите фильм 1980-х годов (не менее 5,000 голосов на IMDb)",
    "film",
  ],
  ["Name a classic novel", "Назовите классический роман", "book"],
  ["Name a classical composer", "Назовите классического композитора", "music"],
  ["Name a video game", "Назовите видеоигру", "game"],
  ["Name a European capital", "Назовите европейскую столицу", "city"],
  ["Name a desert", "Назовите пустыню", "geography"],
  ["Name a programming language", "Назовите язык программирования", "science"],
  ["Name a flightless bird", "Назовите нелетающую птицу", "animal"],
  ["Name a noble gas", "Назовите благородный газ", "science"],
  ["Name a winter sport", "Назовите зимний вид спорта", "sport"],
  ["Name a famous painter", "Назовите известного художника", "person"],
  ['Name an English word starting with "qu"', "Назовите английское слово, начинающееся на «qu»", "wordplay", true],
  ['Name an English word ending in "ough"', "Назовите английское слово, оканчивающееся на «ough»", "wordplay", true],
  ["Name a 5-letter English word", "Назовите английское слово из 5 букв", "wordplay", true],
];

const AMBIGUOUS_CASES: readonly (readonly [string, Category, number])[] = [
  ["Крепкий орешек", "film", 2],
  ["Мстители", "film", 2],
  ["Дюна", "film", 2],
  ["Аватар", "film", 2],
];

describe("stratified bilingual regression corpus (>= 160 cases)", () => {
  it("contains at least 200 indexed factual entities and >= 160 regression cases", () => {
    expect(LOCAL_ENTITY_COUNT).toBeGreaterThanOrEqual(200);
    expect(ENTITY_CASES.length + QUESTION_CASES.length + AMBIGUOUS_CASES.length).toBeGreaterThanOrEqual(160);
  });

  it("achieves 100% accuracy on curated unambiguous entity mappings", () => {
    let passed = 0;
    for (const [ru, category, expected] of ENTITY_CASES) {
      const result = resolveLocalAnswer(ru, category);
      expect(result, `Failed entity: ${ru} (${category})`).toEqual({ kind: "ready", equivalent: expected });
      passed += 1;
    }
    expect(passed / ENTITY_CASES.length).toBeGreaterThanOrEqual(0.95);
  });

  it("never silently resolves ambiguous collisions and returns explicit candidates", () => {
    for (const [ru, category, count] of AMBIGUOUS_CASES) {
      expect(resolveLocalAnswer(ru, category)).toEqual({ kind: "ambiguous" });
      const candidates = resolveLocalCandidates(ru, category);
      expect(candidates.length).toBe(count);
      for (const candidate of candidates) {
        expect(candidate.source).toMatch(/^https:\/\//);
      }
    }
  });

  it("preserves numbers, dates, IMDb votes, and English wordplay predicates 100%", () => {
    for (const [source, expectedText, expectedCategory, wordplay] of QUESTION_CASES) {
      const result = translateQuestion(source);
      expect(result, `Failed question: ${source}`).toEqual({
        text: expectedText,
        category: expectedCategory,
        ...(wordplay ? { wordplay: true } : {}),
      });
    }
  });

  it("supports reverse lookup from canonical English titles for completed-round review", () => {
    expect(lookupLocalRussianTitle("Brave")).toBe("Храбрая сердцем");
    expect(lookupLocalRussianTitle("The Shawshank Redemption")).toBe("Побег из Шоушенка");
    // Ambiguous English title shared by distinct Russian entries ("Грузия" vs "Джорджия") stays null.
    expect(lookupLocalRussianTitle("Georgia")).toBeNull();
  });
});
