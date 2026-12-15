import { GameStateEngine } from "../../core/game-state";
import { resolveLocalAnswer } from "../../entities/local";
import { type Category, translateQuestion } from "../../i18n/questions";

// Candidate selectors from independent extensions. Not a verified live
// contract. Only the normal Daily root route with one compatible visible card.
const CARD = ".ds-card";
const CONTROL = ".prompt, input.ds-input, button.ds-dive-btn";
const BLOCKED = '.gone, .pf-newcat, [hidden], [aria-hidden="true"]';
const OWN = "data-kr2-daily";

type Surface = Readonly<{
  card: Element;
  prompt: HTMLElement;
  label: Text;
  input: HTMLInputElement;
  submit: HTMLButtonElement;
}>;
type PromptChange = Readonly<{ node: Text; original: string; translated: string }>;

function visible(element: HTMLElement): boolean {
  if (!element.isConnected || element.closest(BLOCKED) || !element.getClientRects().length) return false;
  const style = getComputedStyle(element);
  return style.visibility === "visible" && style.display !== "none";
}

function findSurface(cards: readonly Element[]): Surface | null {
  let found: Surface | null = null;
  for (const card of cards) {
    if (!(card instanceof HTMLElement) || !visible(card)) continue;
    const prompts = card.querySelectorAll<HTMLElement>(".prompt");
    const inputs = card.querySelectorAll<HTMLInputElement>("input.ds-input");
    const submits = card.querySelectorAll<HTMLButtonElement>("button.ds-dive-btn");
    if (prompts.length !== 1 || inputs.length !== 1 || submits.length !== 1) continue;
    const prompt = prompts[0], input = inputs[0], submit = submits[0];
    if (!prompt || !input || !submit || !visible(prompt) || !visible(input) || !visible(submit) ||
        input.disabled || input.readOnly || input.type !== "text" ||
        prompt.childNodes.length !== 1 || !(prompt.firstChild instanceof Text)) continue;
    if (found) return null;
    found = { card, prompt, label: prompt.firstChild, input, submit };
  }
  return found;
}

function sameSurface(a: Surface | null, b: Surface): boolean {
  return a?.card === b.card && a.label === b.label && a.input === b.input && a.submit === b.submit;
}

function show(element: HTMLElement, visible: boolean): void {
  element.hidden = !visible;
  element.style.display = visible ? "" : "none";
}

function containsMatch(node: Node, selector: string): boolean {
  return node instanceof Element && (node.matches(selector) || !!node.querySelector(selector));
}

// Local only. No submit injection, timer changes, background polling, or
// network bridge. Explicit insertion is a temporary safe UX until the
// native one-action handoff has been verified on the live game.
export class DailyLocalizer {
  private readonly state = new GameStateEngine();
  private readonly roots = new Map<Element, MutationObserver>();
  private enabled = false;
  private observer?: MutationObserver;
  private listeners?: AbortController;
  private active: Surface | null = null;
  private change?: PromptChange;
  private panel?: HTMLDivElement;
  private original?: HTMLSpanElement;
  private originalButton?: HTMLButtonElement;
  private preview?: HTMLButtonElement;
  private status?: HTMLSpanElement;
  private source = "";
  private category: Category = "general";
  private composing = false;
  private queued = false;
  private sequence = 0;
  private round = 0;

  constructor(private readonly doc: Document) {}

  setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    if (!enabled) {
      this.stop();
      return;
    }
    this.enabled = true;
    this.observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (containsMatch(node, CARD)) {
            this.schedule();
            return;
          }
        }
      }
    });
    this.observer.observe(this.doc, { childList: true, subtree: true });
    this.refresh();
  }

  private schedule(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.refresh();
    });
  }

  private syncRoots(cards: readonly Element[]): void {
    const current = new Set(cards);
    for (const [card, observer] of this.roots) {
      if (!current.has(card)) {
        observer.disconnect();
        this.roots.delete(card);
      }
    }
    for (const card of current) {
      if (this.roots.has(card)) continue;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (this.panel?.contains(record.target)) continue;
          if (record.type === "characterData") {
            if (record.target === this.change?.node && this.change.translated === this.change.node.data) continue;
            if (!record.target.parentElement?.closest(".prompt")) continue;
          } else if (record.type === "attributes") {
            const target = record.target;
            if (!(target instanceof Element) ||
                !(target === card || target.matches(CONTROL) || target.querySelector(CONTROL))) continue;
          } else {
            const target = record.target;
            if (!(target instanceof Element)) continue;
            const relevant = target.closest(".prompt") ||
              [...record.addedNodes, ...record.removedNodes].some(
                (node) => containsMatch(node, CONTROL) || node === this.panel,
              );
            if (!relevant) continue;
          }
          this.schedule();
          return;
        }
      });
      observer.observe(card, {
        subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ["class", "hidden", "aria-hidden", "disabled", "readonly", "type"],
      });
      this.roots.set(card, observer);
    }
  }

  refresh(): void {
    if (!this.enabled) return;
    const candidates = this.doc.location.pathname === "/" ? [...this.doc.querySelectorAll(CARD)] : [];
    // A changed/malformed page must not turn this into a whole-page scanner.
    const cards = candidates.length <= 8 ? candidates : [];
    this.syncRoots(cards);
    const surface = findSurface(cards);
    if (!surface) {
      this.detach();
      return;
    }
    const raw = this.change?.node === surface.label && this.change.translated === surface.label.data
      ? this.change.original : surface.label.data;
    const source = raw.trim();
    if (!source || source.length > 4096) {
      this.detach();
      return;
    }
    if (!sameSurface(this.active, surface) || source !== this.source) {
      this.detach();
      this.attach(surface, source);
    }
    // Reapply an exact translation if the page re-rendered the same English
    // text. If the text changed, detach already restored only our own value.
    if (!this.change || surface.label.data !== this.change.translated) {
      this.restorePrompt();
      const translated = translateQuestion(source);
      if (translated) {
        const original = surface.label.data;
        const offset = original.indexOf(source);
        if (offset >= 0) {
          const value = original.slice(0, offset) + translated.text + original.slice(offset + source.length);
          this.change = { node: surface.label, original, translated: value };
          surface.label.data = value;
          if (this.original) this.original.textContent = original.trim();
        }
      }
    }
    if (this.originalButton) show(this.originalButton, !!this.change);
    if (this.panel && this.panel.parentElement !== surface.prompt.parentElement) surface.prompt.after(this.panel);
    this.resolveDraft();
  }

  private attach(surface: Surface, source: string): void {
    this.active = surface;
    this.source = source;
    this.category = translateQuestion(source)?.category ?? "general";
    this.state.observeRound({
      sequence: ++this.sequence, sessionKey: "daily-dom", roundKey: String(++this.round), question: source,
    });
    this.listeners = new AbortController();
    const options = { signal: this.listeners.signal };
    surface.input.addEventListener("compositionstart", () => {
      this.composing = true;
      this.resolveDraft();
    }, options);
    surface.input.addEventListener("compositionend", () => {
      this.composing = false;
      this.resolveDraft();
    }, options);
    surface.input.addEventListener("input", (event) => {
      if (event instanceof InputEvent && event.isComposing) this.composing = true;
      this.resolveDraft();
    }, options);
    this.createPanel(surface);
  }

  private createPanel(surface: Surface): void {
    const panel = this.doc.createElement("div");
    panel.setAttribute(OWN, "");
    panel.style.cssText = "font:inherit;font-size:.8em;line-height:1.35;overflow-wrap:anywhere;display:flex;flex-wrap:wrap;align-items:center;gap:.35em .6em";
    const originalButton = this.doc.createElement("button");
    const preview = this.doc.createElement("button");
    for (const button of [originalButton, preview]) {
      button.type = "button";
      button.style.cssText = "font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:.25em .5em;cursor:pointer";
      show(button, false);
    }
    originalButton.textContent = "Оригинал";
    originalButton.setAttribute("aria-expanded", "false");
    const original = this.doc.createElement("span");
    original.lang = "en";
    show(original, false);
    const status = this.doc.createElement("span");
    status.setAttribute("role", "status");
    show(status, false);
    panel.append(originalButton, original, preview, status);
    originalButton.addEventListener("click", () => {
      const open = original.hidden;
      show(original, open);
      originalButton.setAttribute("aria-expanded", String(open));
    });
    preview.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      const previous = this.active;
      const snapshot = this.state.snapshot();
      const expected = this.state.readyEquivalent();
      // Revalidate the actual page, input identity, generation and draft
      // before a user-requested write. Never submit the game ourselves.
      this.refresh();
      const current = this.active;
      const equivalent = this.state.readyEquivalent();
      if (!current || previous !== current || this.composing ||
          snapshot.generation !== this.state.snapshot().generation ||
          current.input.value !== snapshot.draft || !equivalent || equivalent !== expected ||
          current.input.disabled || current.input.readOnly) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      if (!setter) return;
      setter.call(current.input, equivalent);
      current.input.dispatchEvent(new Event("input", { bubbles: true }));
      if (current.input.isConnected && !current.input.disabled) current.input.focus({ preventScroll: true });
    });
    this.panel = panel;
    this.originalButton = originalButton;
    this.original = original;
    this.preview = preview;
    this.status = status;
    surface.prompt.after(panel);
  }

  private resolveDraft(): void {
    const surface = this.active;
    if (!surface || !this.preview || !this.status) return;
    const raw = this.change?.node === surface.label && this.change.translated === surface.label.data
      ? this.change.original : surface.label.data;
    if (raw.trim() !== this.source || !surface.input.isConnected) {
      this.renderDraft(null, "");
      this.schedule();
      return;
    }
    if (!this.state.setDraft(surface.input.value, this.composing)) {
      this.state.setDraft("", false);
      this.renderDraft(null, "");
      return;
    }
    if (this.composing || !/[\u0400-\u04ff]/u.test(surface.input.value)) {
      this.renderDraft(null, "");
      return;
    }
    if (this.state.snapshot().translation.kind === "idle") {
      const ticket = this.state.startTranslation();
      if (ticket) this.state.finishTranslation(ticket, resolveLocalAnswer(ticket.draft, this.category));
    }
    const result = this.state.snapshot().translation;
    this.renderDraft(this.state.readyEquivalent(),
      result.kind === "ambiguous" ? "Неоднозначное название — уточните год" :
      result.kind === "unavailable" ? "Локальное соответствие не найдено" : "");
  }

  private renderDraft(equivalent: string | null, message: string): void {
    if (!this.preview || !this.status || !this.panel) return;
    show(this.preview, equivalent !== null);
    const label = equivalent === null ? "" : "Использовать: " + equivalent;
    if (this.preview.textContent !== label) this.preview.textContent = label;
    show(this.status, !!message);
    if (this.status.textContent !== message) this.status.textContent = message;
    this.panel.style.display = this.change || equivalent !== null || message ? "flex" : "none";
  }

  private restorePrompt(): void {
    const change = this.change;
    this.change = undefined;
    if (change && change.node.data === change.translated) change.node.data = change.original;
  }

  private detach(): void {
    this.listeners?.abort();
    this.listeners = undefined;
    this.restorePrompt();
    this.panel?.remove();
    this.panel = undefined;
    this.original = undefined;
    this.originalButton = undefined;
    this.preview = undefined;
    this.status = undefined;
    this.active = null;
    this.source = "";
    this.category = "general";
    this.composing = false;
    this.state.reset(++this.sequence);
  }

  stop(): void {
    this.enabled = false;
    this.observer?.disconnect();
    this.observer = undefined;
    for (const observer of this.roots.values()) observer.disconnect();
    this.roots.clear();
    this.detach();
  }
}
