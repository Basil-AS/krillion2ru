import type { AmbiguousCandidate, TranslationResult } from "../core/game-state";
import type { Category } from "../i18n/questions";

export type EntityRecord = Readonly<{
  category: Exclude<Category, "general" | "wordplay">;
  ru: string;
  en: string;
  year?: number;
  source: string;
}>;

// Independent factual title/entity index, not a game answer bank.
// Sources are public CC0 Wikidata items or official release references,
// with zero rarity, score, or game-acceptance data.
const W = "https://www.wikidata.org/wiki/";

const SEEDS: readonly EntityRecord[] = [
  // Films (including official localized titles that diverge from literal translation + intentional collisions)
  { category: "film", ru: "Храбрая сердцем", en: "Brave", year: 2012, source: "https://movies.disney.com/brave" },
  { category: "film", ru: "Храброе сердце", en: "Braveheart", year: 1995, source: `${W}Q162729` },
  { category: "film", ru: "Унесённые призраками", en: "Spirited Away", year: 2001, source: `${W}Q155653` },
  { category: "film", ru: "В джазе только девушки", en: "Some Like It Hot", year: 1959, source: `${W}Q190086` },
  { category: "film", ru: "Крепкий орешек", en: "Die Hard", year: 1988, source: `${W}Q105598` },
  { category: "film", ru: "Крепкий орешек", en: "Tough Nut", year: 1968, source: `${W}Q1965342` },
  { category: "film", ru: "Мстители", en: "The Avengers", year: 2012, source: `${W}Q182218` },
  { category: "film", ru: "Мстители", en: "The Avengers", year: 1998, source: `${W}Q751487` },
  { category: "film", ru: "Дюна", en: "Dune", year: 2021, source: `${W}Q60834962` },
  { category: "film", ru: "Дюна", en: "Dune", year: 1984, source: `${W}Q1142862` },
  { category: "film", ru: "Аватар", en: "Avatar", year: 2009, source: `${W}Q24871` },
  { category: "film", ru: "Аватар", en: "Avatar", year: 1916, source: `${W}Q3630945` },
  { category: "film", ru: "Начало", en: "Inception", year: 2010, source: `${W}Q25188` },
  { category: "film", ru: "Побег из Шоушенка", en: "The Shawshank Redemption", year: 1994, source: `${W}Q172241` },
  { category: "film", ru: "Бойцовский клуб", en: "Fight Club", year: 1999, source: `${W}Q190050` },
  { category: "film", ru: "Криминальное чтиво", en: "Pulp Fiction", year: 1994, source: `${W}Q104123` },
  { category: "film", ru: "Мальчишник в Вегасе", en: "The Hangover", year: 2009, source: `${W}Q219155` },
  { category: "film", ru: "Челюсти", en: "Jaws", year: 1975, source: `${W}Q189505` },
  { category: "film", ru: "Головоломка", en: "Inside Out", year: 2015, source: `${W}Q6144664` },
  { category: "film", ru: "Зверополис", en: "Zootopia", year: 2016, source: `${W}Q15270647` },
  { category: "film", ru: "Король Лев", en: "The Lion King", year: 1994, source: `${W}Q36479` },
  { category: "film", ru: "Холодное сердце", en: "Frozen", year: 2013, source: `${W}Q246283` },
  { category: "film", ru: "Вверх", en: "Up", year: 2009, source: `${W}Q174811` },
  { category: "film", ru: "ВАЛЛ-И", en: "WALL-E", year: 2008, source: `${W}Q104905` },
  { category: "film", ru: "История игрушек", en: "Toy Story", year: 1995, source: `${W}Q171048` },
  { category: "film", ru: "Рататуй", en: "Ratatouille", year: 2007, source: `${W}Q170035` },
  { category: "film", ru: "Тайна Коко", en: "Coco", year: 2017, source: `${W}Q22970530` },
  { category: "film", ru: "Ходячий замок", en: "Howl's Moving Castle", year: 2004, source: `${W}Q29011` },
  { category: "film", ru: "Мой сосед Тоторо", en: "My Neighbor Totoro", year: 1988, source: `${W}Q39571` },
  { category: "film", ru: "Принцесса Мононоке", en: "Princess Mononoke", year: 1997, source: `${W}Q186572` },
  { category: "film", ru: "Крёстный отец", en: "The Godfather", year: 1972, source: `${W}Q47703` },
  { category: "film", ru: "Тёмный рыцарь", en: "The Dark Knight", year: 2008, source: `${W}Q163872` },
  { category: "film", ru: "Матрица", en: "The Matrix", year: 1999, source: `${W}Q83495` },
  { category: "film", ru: "Интерстеллар", en: "Interstellar", year: 2014, source: `${W}Q13417189` },
  { category: "film", ru: "Чужой", en: "Alien", year: 1979, source: `${W}Q103569` },
  { category: "film", ru: "Бегущий по лезвию", en: "Blade Runner", year: 1982, source: `${W}Q184843` },
  { category: "film", ru: "Назад в будущее", en: "Back to the Future", year: 1985, source: `${W}Q91540` },
  { category: "film", ru: "Парк юрского периода", en: "Jurassic Park", year: 1993, source: `${W}Q167726` },
  { category: "film", ru: "Титаник", en: "Titanic", year: 1997, source: `${W}Q44578` },
  { category: "film", ru: "Форрест Гамп", en: "Forrest Gump", year: 1994, source: `${W}Q134773` },
  { category: "film", ru: "Зелёная миля", en: "The Green Mile", year: 1999, source: `${W}Q208263` },
  { category: "film", ru: "Список Шиндлера", en: "Schindler's List", year: 1993, source: `${W}Q483941` },
  { category: "film", ru: "Молчание ягнят", en: "The Silence of the Lambs", year: 1991, source: `${W}Q133654` },
  { category: "film", ru: "Сияние", en: "The Shining", year: 1980, source: `${W}Q186341` },
  { category: "film", ru: "Психо", en: "Psycho", year: 1960, source: `${W}Q163038` },
  { category: "film", ru: "Паразиты", en: "Parasite", year: 2019, source: `${W}Q61448040` },
  { category: "film", ru: "Всё везде и сразу", en: "Everything Everywhere All at Once", year: 2022, source: `${W}Q83808444` },
  { category: "film", ru: "Оппенгеймер", en: "Oppenheimer", year: 2023, source: `${W}Q108839994` },
  { category: "film", ru: "Барби", en: "Barbie", year: 2023, source: `${W}Q55436290` },
  { category: "film", ru: "Ла-Ла Ленд", en: "La La Land", year: 2016, source: `${W}Q20856804` },
  { category: "film", ru: "Безумный Макс: Дорога ярости", en: "Mad Max: Fury Road", year: 2015, source: `${W}Q1757288` },
  { category: "film", ru: "Гладиатор", en: "Gladiator", year: 2000, source: `${W}Q128518` },
  { category: "film", ru: "Остров проклятых", en: "Shutter Island", year: 2010, source: `${W}Q210364` },
  { category: "film", ru: "Достать ножи", en: "Knives Out", year: 2019, source: `${W}Q57982486` },
  { category: "film", ru: "Один дома", en: "Home Alone", year: 1990, source: `${W}Q104815` },
  { category: "film", ru: "День сурка", en: "Groundhog Day", year: 1993, source: `${W}Q488655` },
  { category: "film", ru: "Шоу Трумана", en: "The Truman Show", year: 1998, source: `${W}Q214801` },
  { category: "film", ru: "Вечное сияние чистого разума", en: "Eternal Sunshine of the Spotless Mind", year: 2004, source: `${W}Q208269` },
  { category: "film", ru: "Пираты Карибского моря", en: "Pirates of the Caribbean", year: 2003, source: `${W}Q46717` },
  { category: "film", ru: "Звёздные войны", en: "Star Wars", year: 1977, source: `${W}Q17738` },
  { category: "film", ru: "Властелин колец", en: "The Lord of the Rings", year: 2001, source: `${W}Q127367` },
  { category: "film", ru: "Метрополис", en: "Metropolis", year: 1927, source: `${W}Q151599` },
  { category: "film", ru: "Огни большого города", en: "City Lights", year: 1931, source: `${W}Q216144` },
  { category: "film", ru: "Новые времена", en: "Modern Times", year: 1936, source: `${W}Q151899` },
  { category: "film", ru: "Касабланка", en: "Casablanca", year: 1942, source: `${W}Q132689` },
  { category: "film", ru: "Гражданин Кейн", en: "Citizen Kane", year: 1941, source: `${W}Q24815` },
  { category: "film", ru: "Прибытие", en: "Arrival", year: 2016, source: `${W}Q20382729` },
  { category: "film", ru: "Гравитация", en: "Gravity", year: 2013, source: `${W}Q2579784` },
  { category: "film", ru: "Марсианин", en: "The Martian", year: 2015, source: `${W}Q18547944` },
  { category: "film", ru: "Волк с Уолл-стрит", en: "The Wolf of Wall Street", year: 2013, source: `${W}Q1392744` },

  // Books
  { category: "book", ru: "1984", en: "1984", year: 1949, source: `${W}Q208460` },
  { category: "book", ru: "О дивный новый мир", en: "Brave New World", year: 1932, source: `${W}Q190368` },
  { category: "book", ru: "451 градус по Фаренгейту", en: "Fahrenheit 451", year: 1953, source: `${W}Q172140` },
  { category: "book", ru: "Убить пересмешника", en: "To Kill a Mockingbird", year: 1960, source: `${W}Q212340` },
  { category: "book", ru: "Великий Гэтсби", en: "The Great Gatsby", year: 1925, source: `${W}Q214371` },
  { category: "book", ru: "Над пропастью во ржи", en: "The Catcher in the Rye", year: 1951, source: `${W}Q183883` },
  { category: "book", ru: "Гордость и предубеждение", en: "Pride and Prejudice", year: 1813, source: `${W}Q170583` },
  { category: "book", ru: "Преступление и наказание", en: "Crime and Punishment", year: 1866, source: `${W}Q165318` },
  { category: "book", ru: "Война и мир", en: "War and Peace", year: 1869, source: `${W}Q161531` },
  { category: "book", ru: "Мастер и Маргарита", en: "The Master and Margarita", year: 1967, source: `${W}Q184805` },
  { category: "book", ru: "Маленький принц", en: "The Little Prince", year: 1943, source: `${W}Q25338` },
  { category: "book", ru: "Хоббит", en: "The Hobbit", year: 1937, source: `${W}Q74287` },
  { category: "book", ru: "Властелин колец", en: "The Lord of the Rings", year: 1954, source: `${W}Q15228` },
  { category: "book", ru: "Гарри Поттер", en: "Harry Potter", year: 1997, source: `${W}Q8337` },
  { category: "book", ru: "Дюна", en: "Dune", year: 1965, source: `${W}Q190192` },
  { category: "book", ru: "Автостопом по галактике", en: "The Hitchhiker's Guide to the Galaxy", year: 1979, source: `${W}Q3107329` },
  { category: "book", ru: "Моби Дик", en: "Moby-Dick", year: 1851, source: `${W}Q174596` },
  { category: "book", ru: "Франкенштейн", en: "Frankenstein", year: 1818, source: `${W}Q150827` },
  { category: "book", ru: "Дракула", en: "Dracula", year: 1897, source: `${W}Q41542` },
  { category: "book", ru: "Алиса в Стране чудес", en: "Alice's Adventures in Wonderland", year: 1865, source: `${W}Q92640` },
  { category: "book", ru: "Сто лет одиночества", en: "One Hundred Years of Solitude", year: 1967, source: `${W}Q178869` },

  // Music
  { category: "music", ru: "Битлз", en: "The Beatles", source: `${W}Q1299` },
  { category: "music", ru: "Квин", en: "Queen", source: `${W}Q15862` },
  { category: "music", ru: "Пинк Флойд", en: "Pink Floyd", source: `${W}Q2306` },
  { category: "music", ru: "Нирвана", en: "Nirvana", source: `${W}Q11649` },
  { category: "music", ru: "Металлика", en: "Metallica", source: `${W}Q15920` },
  { category: "music", ru: "Моцарт", en: "Wolfgang Amadeus Mozart", source: `${W}Q254` },
  { category: "music", ru: "Бетховен", en: "Ludwig van Beethoven", source: `${W}Q255` },
  { category: "music", ru: "Бах", en: "Johann Sebastian Bach", source: `${W}Q1339` },
  { category: "music", ru: "Чайковский", en: "Pyotr Ilyich Tchaikovsky", source: `${W}Q7315` },
  { category: "music", ru: "Шопен", en: "Frédéric Chopin", source: `${W}Q1268` },
  { category: "music", ru: "Вивальди", en: "Antonio Vivaldi", source: `${W}Q1340` },
  { category: "music", ru: "джаз", en: "Jazz", source: `${W}Q8341` },
  { category: "music", ru: "рок", en: "Rock", source: `${W}Q11399` },
  { category: "music", ru: "классическая музыка", en: "Classical music", source: `${W}Q9730` },
  { category: "music", ru: "хип-хоп", en: "Hip hop", source: `${W}Q11401` },

  // Games
  { category: "game", ru: "Ведьмак 3: Дикая Охота", en: "The Witcher 3: Wild Hunt", year: 2015, source: `${W}Q4929788` },
  { category: "game", ru: "Ведьмак 3", en: "The Witcher 3: Wild Hunt", year: 2015, source: `${W}Q4929788` },
  { category: "game", ru: "Майнкрафт", en: "Minecraft", year: 2011, source: `${W}Q49740` },
  { category: "game", ru: "Тетрис", en: "Tetris", year: 1984, source: `${W}Q71910` },
  { category: "game", ru: "Шахматы", en: "Chess", source: `${W}Q718` },
  { category: "game", ru: "Монополия", en: "Monopoly", source: `${W}Q17243` },
  { category: "game", ru: "Колонизаторы", en: "Catan", source: `${W}Q17267` },
  { category: "game", ru: "Каркассон", en: "Carcassonne", source: `${W}Q17266` },
  { category: "game", ru: "Покер", en: "Poker", source: `${W}Q80131` },
  { category: "game", ru: "Бридж", en: "Contract bridge", source: `${W}Q180998` },
  { category: "game", ru: "Скайрим", en: "The Elder Scrolls V: Skyrim", year: 2011, source: `${W}Q323879` },
  { category: "game", ru: "Киберпанк 2077", en: "Cyberpunk 2077", year: 2020, source: `${W}Q3182559` },
  { category: "game", ru: "Одни из нас", en: "The Last of Us", year: 2013, source: `${W}Q1986744` },
  { category: "game", ru: "Портал 2", en: "Portal 2", year: 2011, source: `${W}Q279446` },
  { category: "game", ru: "Супер Марио", en: "Super Mario Bros.", year: 1985, source: `${W}Q11168` },
  { category: "game", ru: "Зельда", en: "The Legend of Zelda", year: 1986, source: `${W}Q12393` },

  // Countries (40+)
  { category: "country", ru: "Франция", en: "France", source: `${W}Q142` },
  { category: "country", ru: "Германия", en: "Germany", source: `${W}Q183` },
  { category: "country", ru: "Италия", en: "Italy", source: `${W}Q38` },
  { category: "country", ru: "Испания", en: "Spain", source: `${W}Q29` },
  { category: "country", ru: "Португалия", en: "Portugal", source: `${W}Q45` },
  { category: "country", ru: "Польша", en: "Poland", source: `${W}Q36` },
  { category: "country", ru: "Швейцария", en: "Switzerland", source: `${W}Q39` },
  { category: "country", ru: "Австрия", en: "Austria", source: `${W}Q40` },
  { category: "country", ru: "Чехия", en: "Czech Republic", source: `${W}Q213` },
  { category: "country", ru: "Венгрия", en: "Hungary", source: `${W}Q28` },
  { category: "country", ru: "Швеция", en: "Sweden", source: `${W}Q34` },
  { category: "country", ru: "Норвегия", en: "Norway", source: `${W}Q20` },
  { category: "country", ru: "Финляндия", en: "Finland", source: `${W}Q33` },
  { category: "country", ru: "Исландия", en: "Iceland", source: `${W}Q189` },
  { category: "country", ru: "Ирландия", en: "Ireland", source: `${W}Q27` },
  { category: "country", ru: "Великобритания", en: "United Kingdom", source: `${W}Q145` },
  { category: "country", ru: "Нидерланды", en: "Netherlands", source: `${W}Q55` },
  { category: "country", ru: "Бельгия", en: "Belgium", source: `${W}Q31` },
  { category: "country", ru: "Греция", en: "Greece", source: `${W}Q41` },
  { category: "country", ru: "Россия", en: "Russia", source: `${W}Q159` },
  { category: "country", ru: "Украина", en: "Ukraine", source: `${W}Q212` },
  { category: "country", ru: "Беларусь", en: "Belarus", source: `${W}Q184` },
  { category: "country", ru: "Казахстан", en: "Kazakhstan", source: `${W}Q232` },
  { category: "country", ru: "Грузия", en: "Georgia", source: `${W}Q230` },
  { category: "country", ru: "Армения", en: "Armenia", source: `${W}Q399` },
  { category: "country", ru: "Турция", en: "Turkey", source: `${W}Q43` },
  { category: "country", ru: "Япония", en: "Japan", source: `${W}Q17` },
  { category: "country", ru: "Китай", en: "China", source: `${W}Q148` },
  { category: "country", ru: "Индия", en: "India", source: `${W}Q668` },
  { category: "country", ru: "Южная Корея", en: "South Korea", source: `${W}Q884` },
  { category: "country", ru: "Вьетнам", en: "Vietnam", source: `${W}Q881` },
  { category: "country", ru: "Таиланд", en: "Thailand", source: `${W}Q869` },
  { category: "country", ru: "Индонезия", en: "Indonesia", source: `${W}Q252` },
  { category: "country", ru: "Австралия", en: "Australia", source: `${W}Q408` },
  { category: "country", ru: "Новая Зеландия", en: "New Zealand", source: `${W}Q664` },
  { category: "country", ru: "Бразилия", en: "Brazil", source: `${W}Q155` },
  { category: "country", ru: "Аргентина", en: "Argentina", source: `${W}Q414` },
  { category: "country", ru: "Чили", en: "Chile", source: `${W}Q298` },
  { category: "country", ru: "Перу", en: "Peru", source: `${W}Q419` },
  { category: "country", ru: "Колумбия", en: "Colombia", source: `${W}Q739` },
  { category: "country", ru: "Боливия", en: "Bolivia", source: `${W}Q750` },
  { category: "country", ru: "Парагвай", en: "Paraguay", source: `${W}Q733` },
  { category: "country", ru: "Канада", en: "Canada", source: `${W}Q16` },
  { category: "country", ru: "Мексика", en: "Mexico", source: `${W}Q96` },
  { category: "country", ru: "США", en: "United States", source: `${W}Q30` },
  { category: "country", ru: "Египет", en: "Egypt", source: `${W}Q79` },
  { category: "country", ru: "Марокко", en: "Morocco", source: `${W}Q1028` },
  { category: "country", ru: "Кения", en: "Kenya", source: `${W}Q114` },
  { category: "country", ru: "Эфиопия", en: "Ethiopia", source: `${W}Q115` },
  { category: "country", ru: "Нигерия", en: "Nigeria", source: `${W}Q1033` },
  { category: "country", ru: "ЮАР", en: "South Africa", source: `${W}Q258` },
  { category: "country", ru: "Мадагаскар", en: "Madagascar", source: `${W}Q1019` },

  // Cities
  { category: "city", ru: "Париж", en: "Paris", source: `${W}Q90` },
  { category: "city", ru: "Лондон", en: "London", source: `${W}Q84` },
  { category: "city", ru: "Берлин", en: "Berlin", source: `${W}Q64` },
  { category: "city", ru: "Рим", en: "Rome", source: `${W}Q220` },
  { category: "city", ru: "Венеция", en: "Venice", source: `${W}Q641` },
  { category: "city", ru: "Милан", en: "Milan", source: `${W}Q490` },
  { category: "city", ru: "Мадрид", en: "Madrid", source: `${W}Q2807` },
  { category: "city", ru: "Лиссабон", en: "Lisbon", source: `${W}Q597` },
  { category: "city", ru: "Прага", en: "Prague", source: `${W}Q1085` },
  { category: "city", ru: "Вена", en: "Vienna", source: `${W}Q1741` },
  { category: "city", ru: "Токио", en: "Tokyo", source: `${W}Q1490` },
  { category: "city", ru: "Киото", en: "Kyoto", source: `${W}Q34600` },
  { category: "city", ru: "Осака", en: "Osaka", source: `${W}Q35765` },
  { category: "city", ru: "Сеул", en: "Seoul", source: `${W}Q8684` },
  { category: "city", ru: "Пекин", en: "Beijing", source: `${W}Q956` },
  { category: "city", ru: "Москва", en: "Moscow", source: `${W}Q649` },
  { category: "city", ru: "Каир", en: "Cairo", source: `${W}Q85` },
  { category: "city", ru: "Нью-Йорк", en: "New York City", source: `${W}Q60` },

  // Geography (rivers, mountains, deserts, seas, US states)
  { category: "geography", ru: "Амазонка", en: "Amazon", source: `${W}Q3783` },
  { category: "geography", ru: "Нил", en: "Nile", source: `${W}Q3392` },
  { category: "geography", ru: "Дунай", en: "Danube", source: `${W}Q1653` },
  { category: "geography", ru: "Волга", en: "Volga", source: `${W}Q626` },
  { category: "geography", ru: "Эверест", en: "Mount Everest", source: `${W}Q513` },
  { category: "geography", ru: "Килиманджаро", en: "Kilimanjaro", source: `${W}Q7296` },
  { category: "geography", ru: "Монблан", en: "Mont Blanc", source: `${W}Q583` },
  { category: "geography", ru: "Сахара", en: "Sahara", source: `${W}Q6583` },
  { category: "geography", ru: "Гоби", en: "Gobi Desert", source: `${W}Q42070` },
  { category: "geography", ru: "Атакама", en: "Atacama Desert", source: `${W}Q47141` },
  { category: "geography", ru: "Тихий океан", en: "Pacific Ocean", source: `${W}Q98` },
  { category: "geography", ru: "Атлантический океан", en: "Atlantic Ocean", source: `${W}Q97` },
  { category: "geography", ru: "Средиземное море", en: "Mediterranean Sea", source: `${W}Q4918` },
  { category: "geography", ru: "Чёрное море", en: "Black Sea", source: `${W}Q166` },
  { category: "geography", ru: "Калифорния", en: "California", source: `${W}Q99` },
  { category: "geography", ru: "Техас", en: "Texas", source: `${W}Q1439` },
  { category: "geography", ru: "Аляска", en: "Alaska", source: `${W}Q797` },
  { category: "geography", ru: "Джорджия", en: "Georgia", source: `${W}Q1428` },

  // Languages
  { category: "language", ru: "французский", en: "French", source: `${W}Q150` },
  { category: "language", ru: "английский", en: "English", source: `${W}Q1860` },
  { category: "language", ru: "русский", en: "Russian", source: `${W}Q7737` },
  { category: "language", ru: "испанский", en: "Spanish", source: `${W}Q1321` },
  { category: "language", ru: "немецкий", en: "German", source: `${W}Q188` },
  { category: "language", ru: "итальянский", en: "Italian", source: `${W}Q652` },
  { category: "language", ru: "португальский", en: "Portuguese", source: `${W}Q5146` },
  { category: "language", ru: "польский", en: "Polish", source: `${W}Q809` },
  { category: "language", ru: "чешский", en: "Czech", source: `${W}Q9056` },
  { category: "language", ru: "украинский", en: "Ukrainian", source: `${W}Q8798` },
  { category: "language", ru: "японский", en: "Japanese", source: `${W}Q5287` },
  { category: "language", ru: "китайский", en: "Chinese", source: `${W}Q7850` },
  { category: "language", ru: "корейский", en: "Korean", source: `${W}Q9176` },
  { category: "language", ru: "арабский", en: "Arabic", source: `${W}Q13955` },
  { category: "language", ru: "суахили", en: "Swahili", source: `${W}Q7838` },
  { category: "language", ru: "амхарский", en: "Amharic", source: `${W}Q28244` },
  { category: "language", ru: "хинди", en: "Hindi", source: `${W}Q1568` },
  { category: "language", ru: "турецкий", en: "Turkish", source: `${W}Q256` },
  { category: "language", ru: "греческий", en: "Greek", source: `${W}Q9129` },
  { category: "language", ru: "финский", en: "Finnish", source: `${W}Q1412` },
  { category: "language", ru: "шведский", en: "Swedish", source: `${W}Q9027` },

  // Animals
  { category: "animal", ru: "тигр", en: "Tiger", source: `${W}Q19939` },
  { category: "animal", ru: "зебра", en: "Zebra", source: `${W}Q3278` },
  { category: "animal", ru: "лев", en: "Lion", source: `${W}Q140` },
  { category: "animal", ru: "леопард", en: "Leopard", source: `${W}Q34706` },
  { category: "animal", ru: "гепард", en: "Cheetah", source: `${W}Q23907` },
  { category: "animal", ru: "слон", en: "Elephant", source: `${W}Q7378` },
  { category: "animal", ru: "жираф", en: "Giraffe", source: `${W}Q15083` },
  { category: "animal", ru: "волк", en: "Wolf", source: `${W}Q18498` },
  { category: "animal", ru: "медведь", en: "Bear", source: `${W}Q11788` },
  { category: "animal", ru: "крот", en: "Mole", source: `${W}Q104826` },
  { category: "animal", ru: "барсук", en: "Badger", source: `${W}Q27066` },
  { category: "animal", ru: "суслик", en: "Ground squirrel", source: `${W}Q245232` },
  { category: "animal", ru: "мамонт", en: "Mammoth", source: `${W}Q36715` },
  { category: "animal", ru: "додо", en: "Dodo", source: `${W}Q43502` },
  { category: "animal", ru: "тираннозавр", en: "Tyrannosaurus", source: `${W}Q14332` },
  { category: "animal", ru: "пингвин", en: "Penguin", source: `${W}Q9147` },
  { category: "animal", ru: "страус", en: "Ostrich", source: `${W}Q17592` },
  { category: "animal", ru: "киви", en: "Kiwi", source: `${W}Q43642` },
  { category: "animal", ru: "сова", en: "Owl", source: `${W}Q25222` },
  { category: "animal", ru: "летучая мышь", en: "Bat", source: `${W}Q28425` },
  { category: "animal", ru: "осьминог", en: "Octopus", source: `${W}Q40152` },
  { category: "animal", ru: "дельфин", en: "Dolphin", source: `${W}Q7369` },
  { category: "animal", ru: "кит", en: "Whale", source: `${W}Q1865281` },
  { category: "animal", ru: "акула", en: "Shark", source: `${W}Q7372` },
  { category: "animal", ru: "кобра", en: "Cobra", source: `${W}Q188996` },
  { category: "animal", ru: "хамелеон", en: "Chameleon", source: `${W}Q37686` },
  { category: "animal", ru: "черепаха", en: "Turtle", source: `${W}Q223044` },
  { category: "animal", ru: "крокодил", en: "Crocodile", source: `${W}Q43169` },
  { category: "animal", ru: "муравей", en: "Ant", source: `${W}Q7386` },
  { category: "animal", ru: "пчела", en: "Bee", source: `${W}Q7391` },
  { category: "animal", ru: "бабочка", en: "Butterfly", source: `${W}Q28319` },

  // Food
  { category: "food", ru: "яблоко", en: "Apple", source: `${W}Q89` },
  { category: "food", ru: "банан", en: "Banana", source: `${W}Q503` },
  { category: "food", ru: "апельсин", en: "Orange", source: `${W}Q13191` },
  { category: "food", ru: "гранат", en: "Pomegranate", source: `${W}Q13188` },
  { category: "food", ru: "морковь", en: "Carrot", source: `${W}Q81` },
  { category: "food", ru: "картофель", en: "Potato", source: `${W}Q10998` },
  { category: "food", ru: "брокколи", en: "Broccoli", source: `${W}Q47722` },
  { category: "food", ru: "пармезан", en: "Parmesan", source: `${W}Q155922` },
  { category: "food", ru: "чеддер", en: "Cheddar", source: `${W}Q217525` },
  { category: "food", ru: "моцарелла", en: "Mozzarella", source: `${W}Q14088` },
  { category: "food", ru: "корица", en: "Cinnamon", source: `${W}Q28165` },
  { category: "food", ru: "базилик", en: "Basil", source: `${W}Q38859` },
  { category: "food", ru: "тирамису", en: "Tiramisu", source: `${W}Q131480` },

  // Science
  { category: "science", ru: "водород", en: "Hydrogen", source: `${W}Q556` },
  { category: "science", ru: "гелий", en: "Helium", source: `${W}Q560` },
  { category: "science", ru: "неон", en: "Neon", source: `${W}Q654` },
  { category: "science", ru: "аргон", en: "Argon", source: `${W}Q696` },
  { category: "science", ru: "кислород", en: "Oxygen", source: `${W}Q629` },
  { category: "science", ru: "золото", en: "Gold", source: `${W}Q897` },
  { category: "science", ru: "серебро", en: "Silver", source: `${W}Q1090` },
  { category: "science", ru: "железо", en: "Iron", source: `${W}Q677` },
  { category: "science", ru: "углерод", en: "Carbon", source: `${W}Q623` },
  { category: "science", ru: "Марс", en: "Mars", source: `${W}Q111` },
  { category: "science", ru: "Венера", en: "Venus", source: `${W}Q313` },
  { category: "science", ru: "Юпитер", en: "Jupiter", source: `${W}Q319` },
  { category: "science", ru: "Сатурн", en: "Saturn", source: `${W}Q193` },
  { category: "science", ru: "Меркурий", en: "Mercury", source: `${W}Q308` },
  { category: "science", ru: "Нептун", en: "Neptune", source: `${W}Q332` },
  { category: "science", ru: "Питон", en: "Python", source: `${W}Q28865` },
  { category: "science", ru: "Раст", en: "Rust", source: `${W}Q575650` },

  // Sport
  { category: "sport", ru: "футбол", en: "Football", source: `${W}Q2736` },
  { category: "sport", ru: "баскетбол", en: "Basketball", source: `${W}Q5372` },
  { category: "sport", ru: "хоккей", en: "Ice hockey", source: `${W}Q41466` },
  { category: "sport", ru: "теннис", en: "Tennis", source: `${W}Q847` },
  { category: "sport", ru: "волейбол", en: "Volleyball", source: `${W}Q1734` },
  { category: "sport", ru: "плавание", en: "Swimming", source: `${W}Q31920` },
  { category: "sport", ru: "биатлон", en: "Biathlon", source: `${W}Q166788` },
  { category: "sport", ru: "фигурное катание", en: "Figure skating", source: `${W}Q38108` },
  { category: "sport", ru: "кёрлинг", en: "Curling", source: `${W}Q136851` },
  { category: "sport", ru: "фехтование", en: "Fencing", source: `${W}Q12100` },

  // People
  { category: "person", ru: "Альберт Эйнштейн", en: "Albert Einstein", source: `${W}Q937` },
  { category: "person", ru: "Исаак Ньютон", en: "Isaac Newton", source: `${W}Q935` },
  { category: "person", ru: "Мария Кюри", en: "Marie Curie", source: `${W}Q7186` },
  { category: "person", ru: "Никола Тесла", en: "Nikola Tesla", source: `${W}Q9036` },
  { category: "person", ru: "Чарльз Дарвин", en: "Charles Darwin", source: `${W}Q1035` },
  { category: "person", ru: "Ада Лавлейс", en: "Ada Lovelace", source: `${W}Q7259` },
  { category: "person", ru: "Алан Тьюринг", en: "Alan Turing", source: `${W}Q7251` },
  { category: "person", ru: "Леонардо да Винчи", en: "Leonardo da Vinci", source: `${W}Q762` },
  { category: "person", ru: "Винсент ван Гог", en: "Vincent van Gogh", source: `${W}Q5582` },
  { category: "person", ru: "Пабло Пикассо", en: "Pablo Picasso", source: `${W}Q5593` },
  { category: "person", ru: "Клод Моне", en: "Claude Monet", source: `${W}Q296` },
  { category: "person", ru: "Юлий Цезарь", en: "Julius Caesar", source: `${W}Q1048` },
  { category: "person", ru: "Клеопатра", en: "Cleopatra", source: `${W}Q635` },
];

function normalize(value: string): string {
  return value.normalize("NFC").trim().toLowerCase().replace(/ё/gu, "е").replace(/\s+/gu, " ");
}

export class LocalEntityIndex {
  private readonly entries = new Map<string, EntityRecord[]>();
  private readonly reverseByEn = new Map<string, EntityRecord[]>();

  constructor(records: readonly EntityRecord[]) {
    for (const record of records) {
      const key = `${record.category}:${normalize(record.ru)}`;
      const candidates = this.entries.get(key) ?? [];
      candidates.push({ ...record });
      this.entries.set(key, candidates);

      const enKey = normalize(record.en);
      const rev = this.reverseByEn.get(enKey) ?? [];
      rev.push({ ...record });
      this.reverseByEn.set(enKey, rev);
    }
  }

  get size(): number {
    let total = 0;
    for (const list of this.entries.values()) total += list.length;
    return total;
  }

  private lookup(draft: string, category: Category): { records: EntityRecord[]; year?: number } {
    if (typeof draft !== "string" || draft.length > 1024 || category === "general" || category === "wordplay") {
      return { records: [] };
    }
    let label = normalize(draft);
    let year: number | undefined;
    if (category === "film" || category === "book" || category === "game") {
      const suffix = /^(.*?)(?: \((\d{4})\)| (\d{4}))$/.exec(label);
      if (suffix?.[1]) {
        label = suffix[1];
        year = Number(suffix[2] ?? suffix[3]);
      }
    } else if (category === "language") {
      label = label.replace(/ язык$/u, "");
    }
    const records = (this.entries.get(`${category}:${label}`) ?? [])
      .filter((record) => year === undefined || record.year === year);
    return { records, year };
  }

  resolve(draft: string, category: Category): TranslationResult {
    const { records, year } = this.lookup(draft, category);
    if (records.length > 1) return { kind: "ambiguous" };
    const record = records[0];
    if (!record) return { kind: "unavailable" };
    // Retain a year explicitly supplied by the user; native acceptance
    // remains entirely up to the game's normal submission mechanism.
    return { kind: "ready", equivalent: year === undefined ? record.en : `${record.en} (${year})` };
  }

  candidates(draft: string, category: Category): readonly AmbiguousCandidate[] {
    const { records } = this.lookup(draft, category);
    if (records.length <= 1) return [];
    return records.slice(0, 4).map((record) => ({
      equivalent: record.year === undefined ? record.en : `${record.en} (${record.year})`,
      label: record.year === undefined ? record.en : `${record.en} (${record.year})`,
      ...(record.year !== undefined ? { year: record.year } : {}),
      source: record.source,
    }));
  }

  // Reverse lookup for completed-round review display (EN canonical -> RU title).
  lookupRussianByEnglish(english: string): string | null {
    if (typeof english !== "string" || english.length > 1024) return null;
    const records = this.reverseByEn.get(normalize(english));
    if (!records || records.length === 0) return null;
    const distinctRu = new Set(records.map((r) => r.ru));
    if (distinctRu.size !== 1) return null;
    return records[0]?.ru ?? null;
  }
}

const index = new LocalEntityIndex(SEEDS);

export const LOCAL_ENTITY_COUNT = index.size;

export function resolveLocalAnswer(draft: string, category: Category): TranslationResult {
  return index.resolve(draft, category);
}

export function resolveLocalCandidates(draft: string, category: Category): readonly AmbiguousCandidate[] {
  return index.candidates(draft, category);
}

export function lookupLocalRussianTitle(english: string): string | null {
  return index.lookupRussianByEnglish(english);
}
