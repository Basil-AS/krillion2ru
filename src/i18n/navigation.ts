// Static exact-match catalog for public navigation and intro chrome on https://krillion.io/.
// Exact-case matching prevents translating arbitrary lowercase prose or answers.
const LABELS = new Map<string, string>([
  ["Daily", "Ежедневная игра"],
  ["Daily Dive", "Ежедневная игра"],
  ["Daily dive", "Ежедневная игра"],
  ["Unlimited", "Безлимит"],
  ["UNLIMITED ∞", "Безлимит ∞"],
  ["Unlimited Classic", "Безлимит · Классика"],
  ["THE ENDLESS DIVE", "Бесконечный заплыв"],
  ["open the dive log ∞", "открыть журнал заплывов ∞"],
  ["Archive", "Архив"],
  ["ARCHIVE ⟲", "Архив ⟲"],
  ["Packs", "Наборы"],
  ["Themed packs", "Тематические наборы"],
  ["THEMED PACKS", "Тематические наборы"],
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

export function translateNavigationAriaLabel(source: string): string | null {
  const normalized = source.trim().replace(/\s+/g, " ").toLowerCase();
  return normalized ? (ARIA_LABELS.get(normalized) ?? null) : null;
}
