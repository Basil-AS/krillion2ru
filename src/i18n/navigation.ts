// Static exact-match catalog for public navigation and intro chrome on https://krillion.io/.
// Exact-case matching prevents translating arbitrary lowercase prose or answers.
const LABELS = new Map<string, string>([
  ["Daily", "Ежедневная игра"],
  ["Daily Dive", "Ежедневная игра"],
  ["Daily dive", "Ежедневная игра"],
  ["THE DAILY DIVE", "ЕЖЕДНЕВНЫЙ ЗАПЛЫВ"],
  ["TODAY'S DIVE", "ЕЖЕДНЕВНЫЙ ЗАПЛЫВ"],
  ["← today's dive", "← ежедневный заплыв"],
  ["7 prompts · 25 seconds each · rarer answers sink deeper", "7 вопросов · по 25 секунд · редкие ответы погружаются глубже"],
  ["dive after dive · rarer answers sink deeper", "заплыв за заплывом · редкие ответы погружаются глубже"],
  ["Unlimited", "Безлимит"],
  ["UNLIMITED ∞", "Безлимит ∞"],
  ["Unlimited Classic", "Безлимит · Классика"],
  ["THE ENDLESS DIVE", "Бесконечный заплыв"],
  ["open the dive log ∞", "открыть журнал заплывов ∞"],
  ["the ocean continues", "океан продолжается"],
  ["UNLOCK UNLIMITED · $5", "ОТКРЫТЬ БЕЗЛИМИТ · $5"],
  ["one time. any unlock removes ads across the whole site.", "единоразово. любая покупка убирает рекламу на всём сайте."],
  ["Archive", "Архив"],
  ["ARCHIVE ⟲", "Архив ⟲"],
  ["Archive ⟲", "Архив ⟲"],
  ["Restore", "Восстановить"],
  ["Packs", "Наборы"],
  ["Themed packs", "Тематические наборы"],
  ["THEMED PACKS", "Тематические наборы"],
  ["themed packs · beyond the daily dive", "тематические наборы · за пределами ежедневного заплыва"],
  ["Party", "Вечеринка"],
  ["Puffer Party", "Вечеринка Puffer"],
  ["Account", "Аккаунт"],
  ["My Krillion", "Мой Krillion"],
  ["Profile", "Профиль"],
  ["Friends", "Друзья"],
  ["Leaderboard", "Рейтинг"],
  ["Stats", "Статистика"],
  ["How to Play", "Как играть"],
  ["FAQ", "Вопросы и ответы"],
  ["Settings", "Настройки"],
  ["Menu", "Меню"],
  ["Dive in", "Погружение"],
  ["BEGIN DESCENT", "НАЧАТЬ ПОГРУЖЕНИЕ"],
  ["▼ BEGIN DESCENT ▼", "▼ НАЧАТЬ ПОГРУЖЕНИЕ ▼"],
  ["DEPTH", "ГЛУБИНА"],
  ["SCORE", "СЧЁТ"],
  ["DIVE", "НЫРНУТЬ"],
  ["▼ rarer answers sink deeper ▼", "▼ редкие ответы погружаются глубже ▼"],
  ["Sign In", "Войти"],
  ["Log In", "Войти"],
  ["Sign Out", "Выйти"],
  ["Log Out", "Выйти"],
  ["Privacy", "Конфиденциальность"],
  ["Terms", "Условия"],
  ["Close", "Закрыть"],
  ["Back", "Назад"],
]);

// The site menu is a static navigation surface. Its card labels may be
// uppercase or split across distinct title/description text nodes.
const MENU_LABELS = new Map<string, string>([
  ["daily dive", "Ежедневная игра"],
  ["unlimited", "Безлимит"],
  ["puffer party", "Вечеринка Puffer"],
  ["archive", "Архив"],
  ["themed packs", "Тематические наборы"],
  ["my krillion", "Мой Krillion"],
  ["friends", "Друзья"],
  ["settings", "Настройки"],
  ["faq", "Вопросы и ответы"],
  ["menu", "Меню"],
  ["dive in", "Погружение"],
  ["merch", "Мерч"],
  ["tees, sweats & caps", "Футболки, свитшоты и кепки"],
  ["try chainle", "Попробовать Chainle"],
  ["fun word association game made by my little brother", "Игра в словесные ассоциации от младшего брата"],
  ["one in a krillion.", "Один на криллион."],
]);

const ARIA_LABELS = new Map<string, string>([
  ["main navigation", "Основная навигация"],
  ["open menu", "Открыть меню"],
  ["close menu", "Закрыть меню"],
  ["open settings", "Открыть настройки"],
  ["open wardrobe", "Открыть гардероб"],
  ["turn sound off", "Выключить звук"],
  ["turn sound on", "Включить звук"],
  ["settings", "Настройки"],
  ["toggle theme", "Переключить тему"],
  ["close", "Закрыть"],
  ["close dialog", "Закрыть окно"],
]);

export function translateNavigationLabel(source: string): string {
  const trimmed = source.trim();
  if (!trimmed) return source;
  const collapsed = trimmed.replace(/\s+/g, " ");
  let translated = LABELS.get(collapsed);
  if (!translated) {
    const promptCount = /^PROMPT\s+(\d+)\s+OF\s+(\d+)$/.exec(collapsed);
    if (promptCount?.[1] && promptCount[2]) {
      translated = `ВОПРОС ${promptCount[1]} ИЗ ${promptCount[2]}`;
    }
  }
  if (!translated) return source;
  const start = source.indexOf(trimmed);
  return `${source.slice(0, start)}${translated}${source.slice(start + trimmed.length)}`;
}

export function translateMenuLabel(source: string): string {
  const ordinary = translateNavigationLabel(source);
  if (ordinary !== source) return ordinary;
  const trimmed = source.trim();
  const translated = MENU_LABELS.get(trimmed.replace(/\s+/gu, " ").toLowerCase());
  if (!trimmed || !translated) return source;
  const start = source.indexOf(trimmed);
  return `${source.slice(0, start)}${translated}${source.slice(start + trimmed.length)}`;
}

export function translateNavigationAriaLabel(source: string): string | null {
  const normalized = source.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized ? (ARIA_LABELS.get(normalized) ?? null) : null;
}
