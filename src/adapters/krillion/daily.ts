import { type AmbiguousCandidate, GameStateEngine, type TranslationTicket } from "../../core/game-state";
import type { DisplayMode } from "../../core/settings";
import { resolveLocalAnswer, resolveLocalCandidates } from "../../entities/local";
import { type Category, translateQuestion } from "../../i18n/questions";
import { BERGAMOT_ID } from "../../translation/bergamot-broker";
import { BergamotClient } from "../../translation/bergamot-client";
import { NativeAnswerTranslator } from "../../translation/native";
import { QuestionPreviewController } from "../../translation/question-preview";
import { TranslationFailover } from "../../translation/failover";
import { MYMEMORY_ID } from "../../translation/mymemory";
import { RemoteAnswerTranslator } from "../../translation/remote-client";
import { isSinglePlayerGameRoute, routeSessionKey } from "./registry";
import { VERDICT_SELECTOR, VerdictLocalizer } from "./verdict";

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
  private readonly native = new NativeAnswerTranslator();
  private readonly bergamot = new BergamotClient();
  private readonly questionTranslation = new QuestionPreviewController(
    () => this.renderQuestion(),
    undefined,
    (source, signal) => this.bergamot.translate("en-ru", source, this.category, signal),
  );
  private readonly remote = new RemoteAnswerTranslator();
  private readonly verdict = new VerdictLocalizer();
  private displayMode: DisplayMode = "ru";
  private bergamotEnabled = false;
  private remoteEnabled = false;
  private exactNativeHandoff = false;
  private readonly failover = new TranslationFailover([{
    id: "browser-native", privacy: "local",
    ready: () => this.native.status === "ready",
    translate: (request, signal) => this.native.translate(request.text, request.question, signal),
  }, {
    id: BERGAMOT_ID, privacy: "local",
    ready: () => this.bergamotEnabled && !this.doc.hidden,
    translate: (request, signal) => this.bergamot.translate("ru-en", request.text, this.category, signal),
  }, {
    id: MYMEMORY_ID, privacy: "remote",
    ready: () => this.remoteEnabled && !this.doc.hidden,
    translate: (request, signal) => this.canRemote(request.text)
      ? this.remote.translate(request.text, request.question, signal)
      : Promise.resolve(null),
  }]);
  private readonly roots = new Map<Element, MutationObserver>();
  private enabled = false;
  private faulted = false;
  private observer?: MutationObserver;
  private listeners?: AbortController;
  private active: Surface | null = null;
  private change?: PromptChange;
  private panel?: HTMLDivElement;
  private original?: HTMLSpanElement;
  private originalButton?: HTMLButtonElement;
  private preview?: HTMLButtonElement;
  private status?: HTMLSpanElement;
  private candidatesBox?: HTMLSpanElement;
  private nativeButton?: HTMLButtonElement;
  private questionButton?: HTMLButtonElement;
  private questionPreview?: HTMLSpanElement;
  private machinePreview = false;
  private machineProvider = "";
  private source = "";
  private category: Category = "general";
  private composing = false;
  private trustedDraft: string | null = null;
  private queued = false;
  private sequence = 0;
  private round = 0;
  private lastSessionKey = "";

  constructor(private readonly doc: Document) {}

  suspend(): void {
    if (!this.enabled || this.faulted) return;
    try {
      // Cancel work for the hidden tab, retaining the actual user's input.
      this.state.setDraft("", this.composing);
      this.questionTranslation.setSource(null);
      this.renderDraft(null, "", []);
    } catch {
      this.failOpen();
    }
  }

  setDisplayMode(mode: DisplayMode): void {
    if (mode === this.displayMode) return;
    this.displayMode = mode;
    if (this.enabled && !this.faulted) this.refresh();
  }

  setBergamotEnabled(enabled: boolean): void {
    if (enabled === this.bergamotEnabled) return;
    this.bergamotEnabled = enabled;
    this.questionTranslation.setBergamotEnabled(enabled);
    if (!enabled) this.bergamot.reset();
    this.failover.reset();
    if (this.active) {
      this.state.setDraft("", this.composing);
      this.resolveDraft();
    }
  }

  setExactNativeHandoff(enabled: boolean): void {
    this.exactNativeHandoff = enabled;
  }

  setRemoteEnabled(enabled: boolean): void {
    if (enabled === this.remoteEnabled) return;
    this.remoteEnabled = enabled;
    // Cancel existing work and discard previously consented remote cache
    // entries. The actual native input is never edited here.
    this.remote.reset();
    this.failover.reset();
    if (this.active) {
      this.state.setDraft("", this.composing);
      this.resolveDraft();
    }
  }

  setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.faulted = false;
      this.stop();
      return;
    }
    if (this.enabled || this.faulted) return;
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
            if (!record.target.parentElement?.closest(`.prompt, ${VERDICT_SELECTOR}`)) continue;
          } else if (record.type === "attributes") {
            const target = record.target;
            if (!(target instanceof Element) ||
                !(target === card || target.matches(CONTROL) || target.querySelector(CONTROL))) continue;
          } else {
            const target = record.target;
            if (!(target instanceof Element)) continue;
            const relevant = target.closest(`.prompt, ${VERDICT_SELECTOR}`) ||
              [...record.addedNodes, ...record.removedNodes].some(
                (node) => containsMatch(node, CONTROL) || containsMatch(node, VERDICT_SELECTOR) || node === this.panel,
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
    if (!this.enabled || this.faulted) return;
    try {
      this.refreshUnsafe();
    } catch {
      this.failOpen();
    }
  }

  private failOpen(): void {
    // Fault isolation: stop only the experimental adapter until explicitly
    // disabled and enabled again. Never interrupt the site's own event path.
    this.faulted = true;
    try {
      this.stop();
    } catch {
      this.enabled = false;
    }
  }

  private refreshUnsafe(): void {
    const onGameRoute = isSinglePlayerGameRoute(this.doc.location.pathname);
    const currentSession = routeSessionKey(this.doc.location);
    if (!onGameRoute || (this.lastSessionKey && this.lastSessionKey !== currentSession)) {
      this.questionTranslation.reset();
      this.native.reset();
      this.bergamot.reset();
      this.remote.reset();
      this.failover.reset();
      this.detach();
    }
    this.lastSessionKey = onGameRoute ? currentSession : "";
    const candidates = onGameRoute ? [...this.doc.querySelectorAll(CARD)] : [];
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
    // text. In "original" mode keep the English prompt untouched while still
    // offering draft translation and entity resolution.
    if (this.displayMode === "original") {
      this.restorePrompt();
    } else if (!this.change || surface.label.data !== this.change.translated) {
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
    if (this.originalButton && this.original) {
      show(this.originalButton, !!this.change);
      if (this.displayMode === "bilingual" && this.change) {
        show(this.original, true);
        this.originalButton.setAttribute("aria-expanded", "true");
      } else if (!this.change) {
        show(this.original, false);
        this.originalButton.setAttribute("aria-expanded", "false");
      }
    }
    if (this.displayMode !== "original") {
      this.verdict.localizeWithin(surface.card);
    } else {
      this.verdict.restoreAll();
    }
    if (this.panel && this.panel.parentElement !== surface.prompt.parentElement) surface.prompt.after(this.panel);
    this.questionTranslation.setSource(
      !this.doc.hidden && !this.change && this.displayMode !== "original" ? source : null,
    );
    this.renderQuestion();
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
      this.trustedDraft = null;
      this.resolveDraft();
    }, options);
    surface.input.addEventListener("compositionend", (event) => {
      this.composing = false;
      this.trustedDraft = event.isTrusted ? surface.input.value : null;
      this.resolveDraft(true);
    }, options);
    surface.input.addEventListener("input", (event) => {
      if (event instanceof InputEvent && event.isComposing) this.composing = true;
      const previous = this.trustedDraft;
      // Page-generated events and programmatic prefill never authorize
      // external transfer. Only actual, finished user input does.
      this.trustedDraft = event.isTrusted && !this.composing ? surface.input.value : null;
      if (previous !== this.trustedDraft && this.state.snapshot().draft === surface.input.value) {
        this.state.setDraft("", this.composing);
      }
      this.resolveDraft();
    }, options);
    // Capture only an actual native button activation, before ordinary
    // bubbling handlers. Never cancel, replay, delay or synthesize submit.
    this.doc.defaultView?.addEventListener("click", (event) => {
      if (!this.exactNativeHandoff || !event.isTrusted || event.defaultPrevented ||
          event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          !event.composedPath().includes(surface.submit)) return;
      try {
        this.handoffExact(surface);
      } catch {
        this.failOpen();
      }
    }, { capture: true, signal: this.listeners.signal });
    // Capture trusted Enter press inside the native input before form/React handlers.
    this.doc.defaultView?.addEventListener("keydown", (event) => {
      if (!this.exactNativeHandoff || !event.isTrusted || event.defaultPrevented ||
          event.key !== "Enter" || event.isComposing || event.keyCode === 229 ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          event.target !== surface.input) return;
      try {
        this.handoffExact(surface);
      } catch {
        this.failOpen();
      }
    }, { capture: true, signal: this.listeners.signal });
    this.createPanel(surface);
  }

  private handoffExact(surface: Surface): void {
    // Opt-in prototype: only a complete, already-ready dictionary result
    // for the current trusted draft. Other native actions pass through.
    if (!this.enabled || this.faulted || this.doc.hidden || this.composing ||
        this.active !== surface || this.machinePreview || this.doc.location.pathname !== "/" ||
        surface.submit.disabled || surface.submit.getAttribute("aria-disabled") === "true" ||
        surface.input.disabled || surface.input.readOnly) return;
    const draft = surface.input.value;
    const ready = this.state.readyEquivalent();
    if (!ready || this.trustedDraft !== draft || this.state.snapshot().draft !== draft) return;
    const candidates = [...this.doc.querySelectorAll(CARD)];
    if (candidates.length > 8) return;
    const current = findSurface(candidates);
    if (!current || !sameSurface(current, surface)) return;
    const raw = this.change?.node === current.label && this.change.translated === current.label.data
      ? this.change.original : current.label.data;
    if (raw.trim() !== this.source) return;
    const local = resolveLocalAnswer(draft, this.category);
    if (local.kind !== "ready" || local.equivalent !== ready) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) return;
    setter.call(surface.input, ready);
    surface.input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  private createPanel(surface: Surface): void {
    const panel = this.doc.createElement("div");
    panel.setAttribute(OWN, "");
    panel.style.cssText = "font:inherit;font-size:.8em;line-height:1.35;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:.35em .6em";
    const originalButton = this.doc.createElement("button");
    const preview = this.doc.createElement("button");
    const nativeButton = this.doc.createElement("button");
    const questionButton = this.doc.createElement("button");
    for (const button of [originalButton, preview, nativeButton, questionButton]) {
      button.type = "button";
      button.style.cssText = "font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:.25em .5em;max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;cursor:pointer";
      if (this.doc.defaultView?.matchMedia("(any-pointer: coarse)").matches) {
        button.style.minHeight = "44px";
        button.style.minWidth = "44px";
      }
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
    const candidatesBox = this.doc.createElement("span");
    candidatesBox.style.cssText = "display:inline-flex;flex-wrap:wrap;gap:.35em;max-width:100%";
    show(candidatesBox, false);
    nativeButton.title = "Браузер может загрузить языковую модель. Текст переводится средствами браузера, без внешнего API расширения.";
    const questionPreview = this.doc.createElement("span");
    questionPreview.lang = "ru";
    questionPreview.style.flexBasis = "100%";
    questionPreview.setAttribute("aria-live", "polite");
    show(questionPreview, false);
    questionButton.title = "Подготовить локальную модель английский — русский. Оригинальный вопрос останется видимым.";
    panel.append(originalButton, original, preview, status, candidatesBox, nativeButton, questionButton, questionPreview);
    questionButton.addEventListener("click", (event) => {
      if (!event.isTrusted || !this.enabled || !this.active || this.doc.hidden) return;
      const previous = this.active;
      this.refresh();
      if (previous !== this.active || this.change || !this.questionTranslation.snapshot().source) return;
      this.questionTranslation.activate();
    });
    nativeButton.addEventListener("click", (event) => {
      if (!event.isTrusted || !this.enabled || !this.active) return;
      const previous = this.active;
      this.refresh();
      if (this.active !== previous || this.native.status === "ready" || this.native.status === "preparing") return;
      // Direct invocation from this trusted click preserves activation.
      const task = this.native.prepare();
      this.resolveDraft();
      void task.then((ready) => {
        if (this.enabled && this.doc.location.pathname === "/") this.resolveDraft(ready);
      });
    });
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
      this.insertIntoInput(current, equivalent);
    });
    this.panel = panel;
    this.originalButton = originalButton;
    this.original = original;
    this.preview = preview;
    this.status = status;
    this.candidatesBox = candidatesBox;
    this.nativeButton = nativeButton;
    this.questionButton = questionButton;
    this.questionPreview = questionPreview;
    surface.prompt.after(panel);
  }

  private insertIntoInput(surface: Surface, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) return;
    setter.call(surface.input, value);
    surface.input.dispatchEvent(new Event("input", { bubbles: true }));
    if (surface.input.isConnected && !surface.input.disabled) surface.input.focus({ preventScroll: true });
  }

  private resolveDraft(retryUnavailable = false): void {
    if (!this.enabled || this.faulted) return;
    try {
      this.resolveDraftUnsafe(retryUnavailable);
    } catch {
      this.failOpen();
    }
  }

  private canRemote(draft: string): boolean {
    return this.remoteEnabled && !this.doc.hidden && !this.composing &&
      this.doc.location.pathname === "/" && this.active?.input.value === draft &&
      this.trustedDraft === draft;
  }

  private resolveDraftUnsafe(retryUnavailable: boolean): void {
    const surface = this.active;
    if (!surface || !this.preview || !this.status) return;
    const raw = this.change?.node === surface.label && this.change.translated === surface.label.data
      ? this.change.original : surface.label.data;
    if (raw.trim() !== this.source || !surface.input.isConnected) {
      this.renderDraft(null, "", []);
      this.schedule();
      return;
    }
    if (!this.state.setDraft(surface.input.value, this.composing)) {
      this.state.setDraft("", false);
      this.renderDraft(null, "", []);
      return;
    }
    if (this.composing || !/[\u0400-\u04ff]/u.test(surface.input.value)) {
      this.renderDraft(null, "", []);
      return;
    }
    const previous = this.state.snapshot().translation.kind;
    if (previous === "idle" || (retryUnavailable && previous === "unavailable")) {
      const ticket = this.state.startTranslation();
      if (ticket) {
        this.machinePreview = false;
        this.machineProvider = "";
        const local = resolveLocalAnswer(ticket.draft, this.category);
        if (local.kind === "ambiguous") {
          const candidates = resolveLocalCandidates(ticket.draft, this.category);
          this.state.finishTranslation(ticket, { kind: "ambiguous", candidates });
        } else if (
          local.kind !== "unavailable" ||
          (this.native.status !== "ready" && !this.bergamotEnabled && !this.canRemote(ticket.draft))
        ) {
          // A generic model may not override a known entity or disambiguation.
          this.state.finishTranslation(ticket, local);
        } else {
          this.machinePreview = true;
          const nativeCached = this.native.cached(ticket.draft, this.source);
          const bergamotCached = this.bergamotEnabled
            ? this.bergamot.cached("ru-en", ticket.draft, this.category)
            : null;
          const remoteCached = this.canRemote(ticket.draft) ? this.remote.cached(ticket.draft, this.source) : null;
          if (nativeCached !== null || bergamotCached !== null || remoteCached !== null) {
            this.machineProvider = nativeCached !== null
              ? "browser-native"
              : bergamotCached !== null
                ? BERGAMOT_ID
                : MYMEMORY_ID;
            this.state.finishTranslation(ticket, {
              kind: "ready",
              equivalent: nativeCached ?? bergamotCached ?? remoteCached ?? "",
            });
          } else {
            this.scheduleMachine(ticket, this.source);
          }
        }
      }
    }
    const result = this.state.snapshot().translation;
    const candidates = result.kind === "ambiguous" ? (result.candidates ?? []) : [];
    this.renderDraft(this.state.readyEquivalent(),
      result.kind === "ambiguous" ? "Неоднозначное название — уточните год" :
      result.kind === "pending" ? "Машинный перевод…" :
      result.kind === "unavailable" ? (this.machinePreview ? "Машинный перевод недоступен" : "Локальное соответствие не найдено") : "",
      candidates);
  }

  private scheduleMachine(ticket: TranslationTicket, question: string): void {
    // The local catalog and cache are synchronous. Only fresh inference
    // receives a short coalescing delay; remote-only requests wait longer
    // to avoid sending every partial word. Old drafts cancel before execution.
    const timer = setTimeout(() => {
      ticket.signal.removeEventListener("abort", cancel);
      if (ticket.signal.aborted) return;
      const allowedRemote = this.canRemote(ticket.draft) ? new Set([MYMEMORY_ID]) : new Set<string>();
      void this.failover.translate({ text: ticket.draft, question }, ticket.signal, allowedRemote).then((result) => {
        if (this.state.finishTranslation(ticket, result === null
          ? { kind: "unavailable" } : { kind: "ready", equivalent: result.text })) {
          this.machineProvider = result?.provider ?? "";
          this.resolveDraft();
        }
      }, () => {
        if (this.state.finishTranslation(ticket, { kind: "unavailable" })) this.resolveDraft();
      });
    }, this.native.status === "ready" || this.bergamotEnabled ? 120 : 350);
    const cancel = () => clearTimeout(timer);
    ticket.signal.addEventListener("abort", cancel, { once: true });
  }

  private renderDraft(
    equivalent: string | null,
    message: string,
    candidates: readonly AmbiguousCandidate[],
  ): void {
    if (!this.preview || !this.status || !this.panel) return;
    show(this.preview, equivalent !== null);
    const machineLabel = this.machineProvider === MYMEMORY_ID
      ? "MyMemory: "
      : this.machineProvider === BERGAMOT_ID
        ? "Bergamot: "
        : "Машинный перевод: ";
    const label = equivalent === null ? "" : `${this.machinePreview ? machineLabel : "Использовать: "}${equivalent}`;
    if (this.preview.textContent !== label) this.preview.textContent = label;
    show(this.status, !!message);
    if (this.status.textContent !== message) this.status.textContent = message;
    if (this.candidatesBox) {
      const key = candidates.map((c) => c.equivalent).join("\0");
      if (this.candidatesBox.dataset.kr2Key !== key) {
        this.candidatesBox.dataset.kr2Key = key;
        this.candidatesBox.replaceChildren();
        const coarse = this.doc.defaultView?.matchMedia("(any-pointer: coarse)").matches ?? false;
        for (const candidate of candidates) {
          const btn = this.doc.createElement("button");
          btn.type = "button";
          btn.textContent = `Выбрать: ${candidate.label}`;
          btn.style.cssText = "font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:.25em .5em;max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;cursor:pointer";
          if (coarse) {
            btn.style.minHeight = "44px";
            btn.style.minWidth = "44px";
          }
          btn.addEventListener("click", (event) => {
            if (!event.isTrusted || !this.enabled || this.faulted || this.composing) return;
            const previous = this.active;
            const snapshot = this.state.snapshot();
            this.refresh();
            const current = this.active;
            if (!current || previous !== current ||
                snapshot.generation !== this.state.snapshot().generation ||
                current.input.value !== snapshot.draft ||
                current.input.disabled || current.input.readOnly) return;
            this.insertIntoInput(current, candidate.equivalent);
          });
          this.candidatesBox.append(btn);
        }
      }
      show(this.candidatesBox, candidates.length > 0);
    }
    const nativeStatus = this.native.status;
    const showSetup = nativeStatus !== "unsupported" && nativeStatus !== "ready";
    if (this.nativeButton) {
      show(this.nativeButton, showSetup);
      this.nativeButton.disabled = nativeStatus === "preparing";
      const text = nativeStatus === "preparing" ? "Подготовка модели…" :
        nativeStatus === "failed" ? "Повторить подготовку перевода" : "Подготовить локальный перевод";
      if (this.nativeButton.textContent !== text) this.nativeButton.textContent = text;
    }
    this.renderPanelVisibility();
  }

  private renderQuestion(): void {
    if (!this.questionButton || !this.questionPreview) return;
    const result = this.questionTranslation.snapshot();
    const eligible = !!result.source && !!this.active && this.active.label.data.trim() === result.source &&
      !this.change && this.enabled && !this.doc.hidden && this.doc.location.pathname === "/";
    const supported = eligible && result.model !== "unsupported";
    const showButton = supported && (result.model !== "ready" || result.outcome === "unavailable");
    show(this.questionButton, showButton);
    this.questionButton.disabled = result.model === "preparing";
    const buttonText = result.model === "preparing" ? "Подготовка перевода вопроса…" :
      result.model === "failed" || result.outcome === "unavailable" ? "Повторить перевод вопроса" : "Подготовить перевод вопросов";
    if (this.questionButton.textContent !== buttonText) this.questionButton.textContent = buttonText;
    const text = supported && result.outcome === "ready" && result.text
      ? `Машинный перевод вопроса: ${result.text}`
      : supported && result.outcome === "pending" ? "Перевод вопроса…" : "";
    show(this.questionPreview, !!text);
    if (this.questionPreview.textContent !== text) this.questionPreview.textContent = text;
    this.renderPanelVisibility();
  }

  private renderPanelVisibility(): void {
    if (!this.panel) return;
    this.panel.style.display = [...this.panel.children].some(
      (child) => child instanceof HTMLElement && !child.hidden,
    ) ? "flex" : "none";
  }

  private restorePrompt(): void {
    const change = this.change;
    this.change = undefined;
    if (change && change.node.data === change.translated) change.node.data = change.original;
  }

  private detach(): void {
    this.questionTranslation.setSource(null);
    this.listeners?.abort();
    this.listeners = undefined;
    this.restorePrompt();
    this.verdict.restoreAll();
    this.panel?.remove();
    this.panel = undefined;
    this.original = undefined;
    this.originalButton = undefined;
    this.preview = undefined;
    this.status = undefined;
    this.candidatesBox = undefined;
    this.nativeButton = undefined;
    this.questionButton = undefined;
    this.questionPreview = undefined;
    this.machinePreview = false;
    this.machineProvider = "";
    this.active = null;
    this.source = "";
    this.category = "general";
    this.composing = false;
    this.trustedDraft = null;
    this.state.reset(++this.sequence);
  }

  stop(): void {
    this.enabled = false;
    this.observer?.disconnect();
    this.observer = undefined;
    for (const observer of this.roots.values()) observer.disconnect();
    this.roots.clear();
    this.detach();
    this.questionTranslation.reset();
    this.native.reset();
    this.bergamot.reset();
    this.remote.reset();
    this.failover.reset();
  }
}
