// Scoped, reversible localization of official verdict and correction status text.
// Preserves the official canonical English answer, rarity tier badge, and score.

const VERDICT_PHRASES = new Map<string, string>([
  ["did you mean", "Возможно, вы имели в виду"],
  ["auto-corrected to", "Автоисправление:"],
  ["corrected to", "Исправлено на"],
  ["not in the catch", "Нет в списке ответов"],
  ["not accepted", "Ответ не принят"],
  ["already guessed", "Уже было названо"],
  ["already used", "Уже использовано"],
  ["time's up", "Время вышло"],
  ["times up", "Время вышло"],
  ["out of time", "Время вышло"],
  ["accepted", "Принято"],
  ["rejected", "Отклонено"],
  ["miss", "Промах"],
]);

export const VERDICT_SELECTOR =
  ".ds-correction-hint, .ds-correction-panel, .ds-correction, .ds-reject, .ds-landed, .ds-subline";

type TextChange = Readonly<{ original: string; translated: string }>;

export function translateVerdictPhrase(source: string): string {
  if (typeof source !== "string" || source.length > 512) return source;
  const trimmed = source.trim();
  if (!trimmed) return source;
  const lower = trimmed.toLowerCase();

  const exact = VERDICT_PHRASES.get(lower);
  if (exact) {
    const start = source.indexOf(trimmed);
    return source.slice(0, start) + exact + source.slice(start + trimmed.length);
  }

  // Preserve the official canonical English suggestion after a known prefix.
  const prefixMatch = /^(did you mean|auto-corrected to|corrected to)(:\s*|\s+)(.+)$/i.exec(trimmed);
  if (prefixMatch?.[1] && prefixMatch[3]) {
    const localizedPrefix = VERDICT_PHRASES.get(prefixMatch[1].toLowerCase());
    if (localizedPrefix) {
      const sep = localizedPrefix.endsWith(":") ? " " : (prefixMatch[2] ?? " ");
      const translated = `${localizedPrefix}${sep}${prefixMatch[3]}`;
      const start = source.indexOf(trimmed);
      return source.slice(0, start) + translated + source.slice(start + trimmed.length);
    }
  }

  return source;
}

export class VerdictLocalizer {
  private readonly changes = new Map<Text, TextChange>();

  localizeWithin(root: Element): void {
    const eligible = new Set<Text>();
    const elements = root.querySelectorAll(VERDICT_SELECTOR);
    for (const element of elements) {
      if (element.closest("[data-kr2-daily]")) continue;
      const walker = root.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!text.data.trim()) continue;
        eligible.add(text);
        const existing = this.changes.get(text);
        if (existing?.translated === text.data) continue;
        if (existing) this.restoreNode(text, existing);
        const original = text.data;
        const translated = translateVerdictPhrase(original);
        if (translated === original) continue;
        this.changes.set(text, { original, translated });
        text.data = translated;
      }
    }
    for (const [node, change] of this.changes) {
      if (!eligible.has(node)) this.restoreNode(node, change);
    }
  }

  private restoreNode(node: Text, change: TextChange): void {
    this.changes.delete(node);
    if (node.data === change.translated) node.data = change.original;
  }

  restoreAll(): void {
    for (const [node, change] of this.changes) {
      this.restoreNode(node, change);
    }
  }
}
