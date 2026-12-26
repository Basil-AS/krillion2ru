// Read-only, reversible localization adapter for Puffer Party (/party*) lobby and HUD.
// Localizes lobby chrome, statuses, and known question templates inside .pf-root.
// Strictly excludes player names (.pf-name, .pf-room .h), room codes (.pf-room .c), chat (.pf-chat-list), inputs, and timers.
// Active gameplay prompt & answer translation in Party rounds is handled by DailyLocalizer.

import { translateQuestion } from "../../i18n/questions";
import { classifyKrillionRoute } from "./registry";

const PARTY_ROOT = ".pf-root";
const PARTY_EXCLUDED =
  ".pf-name, .pf-chat-list, .pf-timer, .ds-time-digits, .pf-room .c, .pf-room .h, .ds-card .prompt, input, textarea, [contenteditable], [data-kr2-daily], [data-kr2-prompt-orig], [data-kr2-review]";

const PARTY_LABELS = new Map<string, string>([
  ["puffer party", "Вечеринка Puffer"],
  ["who's playing", "Кто играет"],
  ["how to play", "Как играть"],
  ["your name", "Ваше имя"],
  ["play now", "Играть сейчас"],
  ["rated", "Рейтинговая"],
  ["▶ rated ◀", "▶ РЕЙТИНГОВАЯ ◀"],
  ["quick play", "Быстрая игра"],
  ["near your rating · it moves", "рядом с вашим рейтингом"],
  ["unrated · just for fun", "без рейтинга · ради удовольствия"],
  ["host", "Ведущий"],
  ["▼ host a room ▼", "▼ СОЗДАТЬ КОМНАТУ ▼"],
  ["host a room", "Создать комнату"],
  ["public · listed", "Публичная · в списке"],
  ["private · code only", "Приватная · только по коду"],
  ["anyone can join from the list", "любой может войти из списка"],
  ["join by code", "Войти по коду"],
  ["public rooms", "Открытые комнаты"],
  ["load more", "Показать ещё"],
  ["create room", "Создать комнату"],
  ["join room", "Войти в комнату"],
  ["join", "Войти"],
  ["join ▸", "Войти ▸"],
  ["full", "Заполнена"],
  ["leave room", "Покинуть комнату"],
  ["ready", "Готов"],
  ["not ready", "Не готов"],
  ["waiting for host", "Ожидание ведущего"],
  ["waiting for players", "Ожидание игроков"],
  ["start game", "Начать игру"],
  ["next round", "Следующий раунд"],
  ["play again", "Сыграть снова"],
  ["lobby", "Лобби"],
  ["players", "Игроки"],
  ["room code", "Код комнаты"],
  ["copy code", "Скопировать код"],
  ["copied", "Скопировано"],
  ["round over", "Раунд завершён"],
  ["game over", "Игра окончена"],
  ["leaderboard", "Таблица лидеров"],
  ["standings", "Итоги"],
  ["scores", "Счёт"],
  ["spectating", "Режим зрителя"],
  ["get ready", "Приготовьтесь"],
]);

type TextChange = Readonly<{ original: string; translated: string }>;

export function translatePartyText(source: string): string {
  if (typeof source !== "string" || source.length > 512) return source;
  const trimmed = source.trim();
  if (!trimmed) return source;
  const lower = trimmed.toLowerCase();
  const exact = PARTY_LABELS.get(lower);
  if (exact) {
    const start = source.indexOf(trimmed);
    return source.slice(0, start) + exact + source.slice(start + trimmed.length);
  }
  const showingMatch = /^showing\s+(\d+)$/i.exec(trimmed);
  if (showingMatch?.[1]) {
    const start = source.indexOf(trimmed);
    return `${source.slice(0, start)}Показано: ${showingMatch[1]}${source.slice(start + trimmed.length)}`;
  }
  const sizeMatch = /^(\d+)\s+to\s+(\d+)\s+players$/i.exec(trimmed);
  if (sizeMatch?.[1] && sizeMatch[2]) {
    const start = source.indexOf(trimmed);
    return `${source.slice(0, start)}от ${sizeMatch[1]} до ${sizeMatch[2]} игроков${source.slice(start + trimmed.length)}`;
  }
  const roundMatch = /^Round\s+(\d+)(?:\s+of\s+(\d+))?$/i.exec(trimmed);
  if (roundMatch?.[1]) {
    const label = roundMatch[2] ? `Раунд ${roundMatch[1]} из ${roundMatch[2]}` : `Раунд ${roundMatch[1]}`;
    const start = source.indexOf(trimmed);
    return source.slice(0, start) + label + source.slice(start + trimmed.length);
  }
  const question = translateQuestion(trimmed);
  if (question) {
    const start = source.indexOf(trimmed);
    return source.slice(0, start) + question.text + source.slice(start + trimmed.length);
  }
  return source;
}

export class PartyLocalizer {
  private readonly changes = new Map<Text, TextChange>();
  private enabled = false;
  private observer?: MutationObserver;
  private queued = false;

  constructor(private readonly doc: Document) {}

  setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.stop();
      return;
    }
    if (this.enabled) return;
    this.enabled = true;
    this.observer = new MutationObserver(() => this.schedule());
    this.observer.observe(this.doc, { childList: true, subtree: true, characterData: true });
    this.refresh();
  }

  private schedule(): void {
    if (this.queued || !this.enabled) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.refresh();
    });
  }

  refresh(): void {
    if (!this.enabled) return;
    if (classifyKrillionRoute(this.doc.location.pathname) !== "party") {
      this.restoreAll();
      return;
    }
    const roots = this.doc.querySelectorAll(PARTY_ROOT);
    if (roots.length === 0 || roots.length > 4) {
      this.restoreAll();
      return;
    }
    const eligible = new Set<Text>();
    for (const root of roots) {
      const walker = this.doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        const parent = text.parentElement;
        if (!parent || parent.closest(PARTY_EXCLUDED)) continue;
        if (!text.data.trim()) continue;
        eligible.add(text);
        const existing = this.changes.get(text);
        if (existing?.translated === text.data) continue;
        if (existing) this.restoreNode(text, existing);
        const original = text.data;
        const translated = translatePartyText(original);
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

  private restoreAll(): void {
    for (const [node, change] of this.changes) {
      this.restoreNode(node, change);
    }
  }

  stop(): void {
    this.enabled = false;
    this.observer?.disconnect();
    this.observer = undefined;
    this.restoreAll();
  }
}
