// Read-only, reversible localization adapter for Puffer Party (/party*) lobby and HUD.
// Localizes lobby chrome, statuses, and known question templates inside .pf-root.
// Strictly excludes player names (.pf-name, .pf-room .h), room codes (.pf-room .c), chat (.pf-chat-list), inputs, and timers.
// Active gameplay prompt & answer translation in Party rounds is handled by DailyLocalizer.

import { translateQuestion } from "../../i18n/questions";
import { classifyKrillionRoute } from "./registry";

const PARTY_ROOT = ".pf-root";
const PARTY_PRIVATE =
  ".pf-name, .pf-chat-list, .pf-timer, .ds-time-digits, .pf-room .c, .pf-room .h, .ds-card .prompt, [contenteditable], [data-kr2-daily], [data-kr2-prompt-orig], [data-kr2-review]";
const PARTY_EXCLUDED = `${PARTY_PRIVATE}, input, textarea`;

const PARTY_LABELS = new Map<string, string>([
  ["puffer party", "Вечеринка Puffer"],
  ["pass the puffer · don't let it pop on you", "передавай фугу · не дай ей лопнуть у тебя"],
  ["got it", "Понятно"],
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
  ["room settings", "Настройки комнаты"],
  ["lives", "Жизни"],
  ["min. turn", "Мин. время хода"],
  ["seats", "Места"],
  ["heart cap", "Макс. жизней"],
  ["points / heart", "Очки за жизнь"],
  ["room", "Комната"],
  ["private", "Приватная"],
  ["public", "Публичная"],
  ["wake the puffer", "Разбудить фугу"],
  ["wake the puffer ▼", "РАЗБУДИТЬ ФУГУ ▼"],
  ["auto-join", "Автовход"],
  ["invite", "Пригласить"],
  ["chat", "Чат"],
  ["turn chat off", "Выключить чат"],
  ["turn chat on", "Включить чат"],
  ["send", "Отправить"],
]);

type TextChange = Readonly<{ original: string; translated: string }>;
type PartyAttribute = "placeholder" | "aria-label";

const CHAT_PLACEHOLDERS = new Map([
  ["say something…", "Напишите сообщение…"],
  ["say something...", "Напишите сообщение…"],
  ["say something", "Напишите сообщение…"],
]);

export function translatePartyAttribute(source: string, attribute: PartyAttribute): string {
  const lower = source.trim().toLowerCase();
  if (attribute === "placeholder") return CHAT_PLACEHOLDERS.get(lower) ?? source;
  return PARTY_LABELS.get(lower) ?? source;
}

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
  const roomStatusMatch = /^(\d+\/\d+)\s*·\s*(in the lobby|playing)$/i.exec(trimmed);
  if (roomStatusMatch?.[1] && roomStatusMatch[2]) {
    const stateLabel = roomStatusMatch[2].toLowerCase() === "playing" ? "в игре" : "в лобби";
    const start = source.indexOf(trimmed);
    return `${source.slice(0, start)}${roomStatusMatch[1]} · ${stateLabel}${source.slice(start + trimmed.length)}`;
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
  private readonly placeholderChanges = new Map<Element, TextChange>();
  private readonly ariaChanges = new Map<Element, TextChange>();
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
    this.observer.observe(this.doc, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label"] });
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
    const eligiblePlaceholders = new Set<Element>();
    const eligibleAria = new Set<Element>();
    for (const root of roots) {
      for (const el of root.querySelectorAll("input[placeholder], textarea[placeholder]")) {
        if (el.closest(PARTY_PRIVATE)) continue;
        eligiblePlaceholders.add(el);
        this.localizeAttribute(el, "placeholder", this.placeholderChanges);
      }
      for (const el of root.querySelectorAll('button[aria-label], [role="button"][aria-label]')) {
        if (el.closest(PARTY_PRIVATE)) continue;
        eligibleAria.add(el);
        this.localizeAttribute(el, "aria-label", this.ariaChanges);
      }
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
    for (const [el, change] of this.placeholderChanges) {
      if (!eligiblePlaceholders.has(el)) this.restoreAttribute(el, "placeholder", change, this.placeholderChanges);
    }
    for (const [el, change] of this.ariaChanges) {
      if (!eligibleAria.has(el)) this.restoreAttribute(el, "aria-label", change, this.ariaChanges);
    }
  }

  private localizeAttribute(el: Element, attribute: PartyAttribute, changes: Map<Element, TextChange>): void {
    const current = el.getAttribute(attribute);
    const existing = changes.get(el);
    if (existing?.translated === current) return;
    if (existing) this.restoreAttribute(el, attribute, existing, changes);
    const original = el.getAttribute(attribute);
    if (original === null) return;
    const translated = translatePartyAttribute(original, attribute);
    if (translated === original) return;
    changes.set(el, { original, translated });
    el.setAttribute(attribute, translated);
  }

  private restoreAttribute(el: Element, attribute: PartyAttribute, change: TextChange, changes: Map<Element, TextChange>): void {
    changes.delete(el);
    if (el.getAttribute(attribute) === change.translated) el.setAttribute(attribute, change.original);
  }

  private restoreNode(node: Text, change: TextChange): void {
    this.changes.delete(node);
    if (node.data === change.translated) node.data = change.original;
  }

  private restoreAll(): void {
    for (const [node, change] of this.changes) {
      this.restoreNode(node, change);
    }
    for (const [el, change] of this.placeholderChanges) this.restoreAttribute(el, "placeholder", change, this.placeholderChanges);
    for (const [el, change] of this.ariaChanges) this.restoreAttribute(el, "aria-label", change, this.ariaChanges);
  }

  stop(): void {
    this.enabled = false;
    this.observer?.disconnect();
    this.observer = undefined;
    this.restoreAll();
  }
}
