// Deliberately exact catalog for stable navigation labels and ARIA labels.
// Dynamic game text is never translated here.
const labels = new Map<string, string>([
  ["Daily Dive", "Ежедневная игра"],
  ["Daily dive", "Ежедневная игра"],
  ["Themed packs", "Тематические наборы"],
  ["Themed Packs", "Тематические наборы"],
  ["Unlimited", "Без ограничений"],
  ["Puffer Party", "Puffer Party"],
  ["Archive", "Архив"],
  ["My Krillion", "Мой Krillion"],
  ["Friends", "Друзья"],
  ["Settings", "Настройки"],
  ["Help", "Помощь"],
  ["FAQ", "Частые вопросы"],
  ["How to play", "Как играть"],
  ["How to Play", "Как играть"],
  ["About", "Об игре"],
  ["Menu", "Меню"],
  ["Account", "Аккаунт"],
  ["Sign in", "Войти"],
  ["Log in", "Войти"],
  ["Sign out", "Выйти"],
  ["Play", "Играть"],
  ["Leaderboards", "Таблица лидеров"],
  ["Stats", "Статистика"],
  ["Close", "Закрыть"],
]);

const ariaLabels = new Map<string, string>([
  ["Main navigation", "Основная навигация"],
  ["Open menu", "Открыть меню"],
  ["Close menu", "Закрыть меню"],
]);

export function translateNavigationLabel(source: string): string {
  const trimmed = source.trim();
  const translation = labels.get(trimmed);
  if (!translation || translation === trimmed) return source;
  const start = source.indexOf(trimmed);
  return source.slice(0, start) + translation + source.slice(start + trimmed.length);
}

export function translateNavigationAriaLabel(source: string): string | null {
  const trimmed = source.trim();
  return ariaLabels.get(trimmed) ?? null;
}
