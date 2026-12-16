// Deliberately small, exact catalog. Dynamic game text is not translated here.
const labels = new Map<string, string>([
  ["Daily Dive", "Ежедневная игра"],
  ["Daily dive", "Ежедневная игра"],
  ["Themed packs", "Тематические наборы"],
  ["Unlimited", "Без ограничений"],
  ["Puffer Party", "Puffer Party"],
  ["Archive", "Архив"],
  ["My Krillion", "Мой Krillion"],
  ["Friends", "Друзья"],
  ["Settings", "Настройки"],
  ["Help", "Помощь"],
  ["FAQ", "Частые вопросы"],
  ["How to play", "Как играть"],
  ["About", "Об игре"],
]);

export function translateNavigationLabel(source: string): string {
  const trimmed = source.trim();
  const translation = labels.get(trimmed);
  if (!translation || translation === trimmed) return source;
  const start = source.indexOf(trimmed);
  return source.slice(0, start) + translation + source.slice(start + trimmed.length);
}
