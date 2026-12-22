// Read-only, reversible localization adapter for Puffer Party (/party*).
// Localizes lobby chrome, HUD statuses, and known question templates inside .pf-root.
// Strictly excludes player names (.pf-name), chat (.pf-chat-list), inputs, and timers.
// Zero network/remote translation calls.

import { translateQuestion } from "../../i18n/questions";
import { classifyKrillionRoute } from "./registry";

const PARTY_ROOT = ".pf-root";
const PARTY_EXCLUDED = ".pf-name, .pf-chat-list, .pf-timer, input, textarea, [contenteditable], [data-kr2-daily], [data-kr2-review]";

const PARTY_LABELS = new Map<string, string>([
  ["Puffer Party", "Вечеринка Puffer"],
  ["Create Room", "Создать комнату"],
  ["Join Room", "Войти в комнату"],
  ["Join", "Войти"],
  ["Leave Room", "Покинуть комнату"],
  ["Ready", "Готов"],
  ["Not Ready", "Не готов"],
  ["Waiting for host", "Ожидание ведущего"],
  ["Waiting for players", "Ожидание игроков"],
  ["Start Game", "Начать игру"],
  ["Next Round", "Следующий раунд"],
  ["Play Again", "Сыграть снова"],
  ["Lobby", "Лобби"],
  ["Players", "Игроки"],
  ["Room Code", "Код комнаты"],
  ["Copy Code", "Скопировать код"],
  ["Copied", "Скопировано"],
  ["Host", "Ведущий"],
  ["Round Over", "Раунд завершён"],
  ["Game Over", "Игра окончена"],
  ["Leaderboard", "Таблица лидеров"],
  ["Standings", "Итоги"],
  ["Scores", "Счёт"],
  ["Spectating", "Режим зрителя"],
  ["Get Ready", "Приготовьтесь"],
]);

type TextChange = Readonly<{ original: string; translated: string }>;

export function translatePartyText(source: string): string {
  if (typeof source !== "string" || source.length > 512) return source;
  const trimmed = source.trim();
  if (!trimmed) return source;
  const exact = PARTY_LABELS.get(trimmed);
  if (exact) {
    const start = source.indexOf(trimmed);
    return source.slice(0, start) + exact + source.slice(start + trimmed.length);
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
