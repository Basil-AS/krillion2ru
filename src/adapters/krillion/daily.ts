import { type AmbiguousCandidate, GameStateEngine, type TranslationTicket } from "../../core/game-state";
import { ANSWER_MODES, ANSWER_MODE_LABELS, DEFAULT_HOTKEYS, matchesHotkey, transliterate, type AnswerMode } from "../../core/answer-workflow";
import { appendTransliterationCandidate, compareCandidates, rankAutoCandidates } from "../../translation/candidates";
import { DEFAULT_SETTINGS, type Settings, type DisplayMode } from "../../core/settings";
import { resolveLocalAnswer, resolveLocalCandidates } from "../../entities/local";
import { type Category, translateQuestion } from "../../i18n/questions";
import { BERGAMOT_ID } from "../../translation/bergamot-broker";
import { BergamotClient } from "../../translation/bergamot-client";
import { TranslationFailover } from "../../translation/failover";
import { MYMEMORY_ID } from "../../translation/mymemory";
import { NativeAnswerTranslator } from "../../translation/native";
import { OnlineTranslationClient } from "../../translation/online-client";
import { providerDisplayName, resolveOnlineProviderOrder } from "../../translation/providers";
import { QuestionPreviewController } from "../../translation/question-preview";
import { RemoteAnswerTranslator } from "../../translation/remote-client";
import { classifyKrillionRoute, isPlayableGameRoute, routeSessionKey } from "./registry";
import { VERDICT_SELECTOR, VerdictLocalizer } from "./verdict";

const CARD = ".ds-card";
const DOCK = "form.ds-dock, .ds-dock";
const CONTROL = ".prompt, input.ds-input, button.ds-dive-btn";
const BLOCKED = '.gone, .pf-newcat, [hidden], [aria-hidden="true"]';
const OWN = "data-kr2-daily";
const ONLINE_MULTI_ID = "online-multi";

type Surface = Readonly<{
  card: Element;
  dock: Element | null;
  prompt: HTMLElement;
  label: Text;
  input: HTMLInputElement | null;
  submit: HTMLButtonElement | null;
}>;
type PromptChange = Readonly<{ node: Text; original: string; translated: string }>;
type PlaceholderChange = Readonly<{ input: HTMLInputElement; original: string; translated: string }>;

const INPUT_PLACEHOLDERS = new Map<string, string>([
  ["type one answer…", "введите ответ…"],
  ["type one answer...", "введите ответ…"],
  ["type your answer…", "введите ответ…"],
  ["type your answer...", "введите ответ…"],
]);

function visible(element: HTMLElement): boolean {
  if (!element.isConnected || element.closest(BLOCKED) || !element.getClientRects().length) return false;
  const style = getComputedStyle(element);
  return style.visibility === "visible" && style.display !== "none";
}

function isGameInput(input: HTMLInputElement): boolean {
  if (!visible(input) || input.disabled || input.readOnly) return false;
  if (input.type && input.type !== "text") return false;
  // Never hijack Puffer Party lobby nickname (maxlength=16) or room code (maxlength=4) inputs.
  if (input.closest(".pf-door")) return false;
  return true;
}

function findPromptText(prompt: HTMLElement): Text | null {
  if (prompt.childNodes.length === 1 && prompt.firstChild instanceof Text) {
    return prompt.firstChild;
  }
  let found: Text | null = null;
  for (const child of prompt.childNodes) {
    if (child instanceof Text && child.data.trim()) {
      if (found) return null;
      found = child;
    } else if (child instanceof Element) {
      return null;
    }
  }
  return found;
}

function findSurface(doc: Document, cards: readonly Element[]): Surface | null {
  let found: Surface | null = null;
  for (const card of cards) {
    if (!(card instanceof HTMLElement) || !visible(card)) continue;
    const prompts = card.querySelectorAll<HTMLElement>(".prompt");
    if (prompts.length !== 1) continue;
    const prompt = prompts[0];
    if (!prompt || !visible(prompt)) continue;
    const label = findPromptText(prompt);
    if (!label) continue;

    // Layout A (synthetic fixtures): input and submit are inside .ds-card.
    const cardInputs = [...card.querySelectorAll<HTMLInputElement>("input.ds-input")].filter(isGameInput);
    const cardSubmits = [...card.querySelectorAll<HTMLButtonElement>("button.ds-dive-btn")].filter(visible);
    if (cardInputs.length === 1 && cardSubmits.length === 1 && cardInputs[0] && cardSubmits[0]) {
      if (found) return null;
      found = { card, dock: null, prompt, label, input: cardInputs[0], submit: cardSubmits[0] };
      continue;
    }

    // Layout B (live krillion.io): .ds-card holds the prompt while form.ds-dock is a sibling inside .ds-root.
    const dsRoot = card.closest(".ds-root");
    const root = dsRoot ?? doc.body;
    const docks = [...root.querySelectorAll<HTMLElement>(DOCK)].filter(visible);
    let matchedDock = false;
    for (const dock of docks) {
      if (dock.closest(".pf-door")) continue;
      const dockInputs = [...dock.querySelectorAll<HTMLInputElement>("input.ds-input")].filter(isGameInput);
      const dockSubmits = [...dock.querySelectorAll<HTMLButtonElement>("button.ds-dive-btn")].filter(visible);
      if (dockInputs.length === 1 && dockSubmits.length === 1 && dockInputs[0] && dockSubmits[0]) {
        if (found) return null;
        found = { card, dock, prompt, label, input: dockInputs[0], submit: dockSubmits[0] };
        matchedDock = true;
        break;
      }
    }
    // Live krillion.io preview phase: .ds-card .prompt is visible ~2s before form.ds-dock mounts.
    if (!matchedDock && dsRoot) {
      if (found) return null;
      found = { card, dock: null, prompt, label, input: null, submit: null };
    }
  }
  return found;
}

function sameSurface(a: Surface | null, b: Surface): boolean {
  return (
    a?.card === b.card &&
    a.dock === b.dock &&
    a.label === b.label &&
    a.input === b.input &&
    a.submit === b.submit
  );
}

function show(element: HTMLElement, visibleFlag: boolean): void {
  element.hidden = !visibleFlag;
  element.style.display = visibleFlag ? "" : "none";
}

function containsMatch(node: Node, selector: string): boolean {
  return node instanceof Element && (node.matches(selector) || !!node.querySelector(selector));
}

export class DailyLocalizer {
  private readonly state = new GameStateEngine();
  private readonly native = new NativeAnswerTranslator();
  private readonly bergamot = new BergamotClient();
  private readonly online = new OnlineTranslationClient();
  private readonly questionTranslation = new QuestionPreviewController(
    () => this.onQuestionTranslationChanged(),
    undefined,
    (source, signal) => this.bergamot.translate("en-ru", source, this.category, signal),
    (source, signal) => this.online.translate("en", "ru", source, this.category, signal).then((r) => r?.text ?? null),
  );
  private readonly remote = new RemoteAnswerTranslator();
  private readonly verdict = new VerdictLocalizer();
  private displayMode: DisplayMode = "ru";
  private workflow = DEFAULT_SETTINGS;
  private answerMode: AnswerMode = "auto";
  private workflowKey = "";
  private modeButton?: HTMLButtonElement;
  private collapsedCandidates = false;
  private bergamotEnabled = false;
  private onlineEnabled = false;
  private remoteEnabled = false;
  private exactNativeHandoff = false;
  private lastOnlineProvider = "";
  private readonly failover = new TranslationFailover([{
    id: "browser-native", privacy: "local",
    ready: () => this.native.status === "ready",
    translate: (request, signal) => this.native.translate(request.text, request.question, signal),
  }, {
    id: BERGAMOT_ID, privacy: "local",
    ready: () => this.bergamotEnabled && !this.doc.hidden,
    translate: (request, signal) => this.bergamot.translate("ru-en", request.text, this.category, signal),
  }, {
    id: ONLINE_MULTI_ID, privacy: "remote", managesHealth: true, budgetWeight: 3,
    ready: () => this.onlineEnabled && !this.doc.hidden,
    translate: async (request, signal, budgetMs) => {
      if (!this.canOnlineAnswer(request.text)) return null;
      const res = await this.online.translate("ru", "en", request.text, this.category, signal, this.questionContext(), Math.max(1, budgetMs - 100));
      if (signal.aborted) return null;
      this.lastOnlineProvider = res?.provider ?? "";
      return res?.text ?? null;
    },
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
  private promptOriginal?: HTMLDivElement;
  private dockResizeObserver?: ResizeObserver;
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
  private placeholderChange?: PlaceholderChange;

  constructor(private readonly doc: Document) {}

  suspend(): void {
    if (!this.enabled || this.faulted) return;
    try {
      this.state.setDraft("", this.composing);
      this.questionTranslation.setSource(null);
      this.renderDraft(null, "", []);
    } catch {
      this.failOpen();
    }
  }

  setWorkflow(settings: Settings): void {
    // Store only in memory; no credentials are rendered in the game.
    const key = JSON.stringify([settings.answerMode, settings.providerStrategy, settings.selectionPolicy,
      settings.compareProviders, settings.hotkeysEnabled, settings.hotkeys, settings.shareQuestionContext, settings.autoTranslateOnline, settings.bergamotEnabled, settings.remoteMyMemory,
      settings.partyEnabled, settings.provider, settings.yandexApiKey, settings.yandexFolderId,
      settings.deeplApiKey, settings.libreUrl, settings.libreApiKey]);
    if (key === this.workflowKey) return;
    if (this.workflow.answerMode !== settings.answerMode) this.answerMode = settings.answerMode;
    this.workflow = settings;
    this.workflowKey = key;
    this.online.reset();
    this.failover.reset();
    if (this.active) {
      this.state.setDraft("", this.composing);
      this.refresh();
    }
  }

  private isGameRoute(): boolean {
    const path = this.doc.location.pathname;
    return isPlayableGameRoute(path) && (classifyKrillionRoute(path) !== "party" || this.workflow.partyEnabled);
  }

  private questionContext(): string | undefined {
    return this.workflow.shareQuestionContext ? (translateQuestion(this.source)?.text ?? this.source).slice(0, 1024) : undefined;
  }

  private cycleMode(): void {
    this.answerMode = ANSWER_MODES[(ANSWER_MODES.indexOf(this.answerMode) + 1) % ANSWER_MODES.length] ?? "auto";
    this.resolveDraft(true);
  }

  private handleShortcut(event: KeyboardEvent, surface: Surface): boolean {
    if (!this.workflow.hotkeysEnabled || !surface.input || surface.input.disabled || surface.input.readOnly || this.composing || event.repeat || !this.isGameRoute() ||
        this.doc.hidden || this.doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])')) return false;
    const keys = this.workflow.hotkeys ?? DEFAULT_HOTKEYS;
    const result = this.state.snapshot().translation;
    const candidates = result.kind === "ready" || result.kind === "ambiguous" ? result.candidates ?? [] : [];
    if (matchesHotkey(event, keys.mode)) this.cycleMode();
    else if (matchesHotkey(event, keys.original)) this.setDisplayMode(this.displayMode === "original" ? (this.workflow.displayMode === "original" ? "bilingual" : this.workflow.displayMode) : "original");
    else if (matchesHotkey(event, keys.insert)) {
      const equivalent = this.state.readyEquivalent();
      if (!equivalent || surface.input?.value !== this.state.snapshot().draft) return false;
      this.insertIntoInput(surface, equivalent);
    } else if (candidates.length && (matchesHotkey(event, keys.previous) || matchesHotkey(event, keys.next))) {
      const index = candidates.findIndex((item) => item.equivalent === this.state.readyEquivalent());
      const delta = matchesHotkey(event, keys.previous) ? -1 : 1;
      const next = index < 0 ? (delta < 0 ? candidates.length - 1 : 0) : (index + delta + candidates.length) % candidates.length;
      this.collapsedCandidates = false;
      const candidate = candidates[next];
      if (!candidate) return false;
      this.state.selectEquivalent(candidate.equivalent);
      this.resolveDraft();
    } else if (event.key === "Escape" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
        candidates.length && !this.collapsedCandidates) {
      this.collapsedCandidates = true;
      this.resolveDraft();
    } else return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    return true;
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

  setOnlineEnabled(enabled: boolean): void {
    if (enabled === this.onlineEnabled) return;
    this.onlineEnabled = enabled;
    this.questionTranslation.setOnlineEnabled(enabled);
    if (!enabled) this.online.reset();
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
        if (record.type === "attributes") {
          if (record.target instanceof Element && record.target.matches(".ds-root, .ds-card, form.ds-dock, .ds-dock")) {
            this.schedule();
            return;
          }
          continue;
        }
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (containsMatch(node, `${CARD}, ${DOCK}, input.ds-input`)) {
            this.schedule();
            return;
          }
        }
      }
    });
    this.observer.observe(this.doc, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-phase", "hidden", "aria-hidden", "class"],
    });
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
          if (this.panel?.contains(record.target) || this.promptOriginal?.contains(record.target)) continue;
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
    this.faulted = true;
    try {
      this.stop();
    } catch {
      this.enabled = false;
    }
  }

  private onQuestionTranslationChanged(): void {
    if (!this.enabled || this.faulted) return;
    this.applyPromptTranslation();
    this.renderQuestion();
  }

  private syncPromptOriginal(surface: Surface): void {
    const isLiveLayout = Boolean(surface.dock || surface.card.closest(".ds-root"));
    if (!isLiveLayout || !this.change || this.displayMode !== "bilingual") {
      this.promptOriginal?.remove();
      this.promptOriginal = undefined;
      return;
    }
    if (!this.promptOriginal) {
      const el = this.doc.createElement("div");
      el.setAttribute("data-kr2-prompt-orig", "");
      el.lang = "en";
      el.style.cssText =
        "font-family:var(--font-display,'VT323','Kr2TerminalCyr',monospace);font-size:clamp(19px,2.4vw,24px);line-height:1.3;opacity:.88;margin-top:8px;text-align:center;font-weight:400;letter-spacing:.02em;pointer-events:none;user-select:text;overflow-wrap:anywhere";
      this.promptOriginal = el;
    }
    const text = this.change.original.trim();
    if (this.promptOriginal.textContent !== text) this.promptOriginal.textContent = text;
    if (this.promptOriginal.previousElementSibling !== surface.prompt) {
      surface.prompt.after(this.promptOriginal);
    }
  }

  private applyPromptTranslation(): void {
    const surface = this.active;
    if (!surface) return;
    if (this.displayMode === "original") {
      this.restorePrompt();
      this.syncPromptOriginal(surface);
      return;
    }
    const source = this.source;
    const localTemplate = translateQuestion(source);
    const machineSnap = this.questionTranslation.snapshot();
    const translatedText = localTemplate?.text ??
      (machineSnap.source === source && machineSnap.outcome === "ready" ? machineSnap.text : null);

    if (!translatedText) {
      this.syncPromptOriginal(surface);
      return;
    }
    if (this.change?.node === surface.label && surface.label.data === this.change.translated) {
      this.syncPromptOriginal(surface);
      return;
    }

    this.restorePrompt();
    const original = surface.label.data;
    const offset = original.indexOf(source);
    if (offset >= 0) {
      const value = original.slice(0, offset) + translatedText + original.slice(offset + source.length);
      this.change = { node: surface.label, original, translated: value };
      surface.label.data = value;
      if (this.original) this.original.textContent = original.trim();
    }
    this.syncPromptOriginal(surface);
    if (this.originalButton && this.original) {
      const showInPanel = Boolean(this.change) && !surface.dock;
      show(this.originalButton, showInPanel);
      if (showInPanel && this.displayMode === "bilingual") {
        show(this.original, true);
        this.originalButton.setAttribute("aria-expanded", "true");
      } else if (!showInPanel) {
        show(this.original, false);
        this.originalButton.setAttribute("aria-expanded", "false");
      }
    }
    this.renderPanelVisibility();
  }

  private refreshUnsafe(): void {
    const onGameRoute = this.isGameRoute();
    const currentSession = routeSessionKey(this.doc.location);
    if (!onGameRoute || (this.lastSessionKey && this.lastSessionKey !== currentSession)) {
      this.questionTranslation.reset();
      this.native.reset();
      this.bergamot.reset();
      this.online.reset();
      this.remote.reset();
      this.failover.reset();
      this.detach();
    }
    this.lastSessionKey = onGameRoute ? currentSession : "";
    const candidates = onGameRoute ? [...this.doc.querySelectorAll(CARD)] : [];
    const cards = candidates.length <= 8 ? candidates : [];
    this.syncRoots(cards);
    const surface = findSurface(this.doc, cards);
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

    this.applyPromptTranslation();

    if (this.originalButton && this.original) {
      const showInPanel = Boolean(this.change) && !surface.dock;
      show(this.originalButton, showInPanel);
      if (showInPanel && this.displayMode === "bilingual") {
        show(this.original, true);
        this.originalButton.setAttribute("aria-expanded", "true");
      } else {
        show(this.original, false);
        this.originalButton.setAttribute("aria-expanded", "false");
      }
    }

    this.syncInputPlaceholder(surface);
    if (this.displayMode !== "original") {
      this.verdict.localizeWithin(surface.card);
      const root = surface.card.closest(".ds-root");
      if (root && root !== surface.card) this.verdict.localizeWithin(root);
    } else {
      this.verdict.restoreAll();
    }

    this.ensurePanelMounted(surface);

    const hasLocalTemplate = translateQuestion(source) !== null;
    this.questionTranslation.setSource(
      !this.doc.hidden && !hasLocalTemplate && this.displayMode !== "original" ? source : null,
    );
    this.renderQuestion();
    this.resolveDraft();
  }

  private positionDockPanel(surface: Surface): void {
    if (!this.panel || !surface.dock) return;
    const rect = surface.dock.getBoundingClientRect();
    const view = this.doc.defaultView;
    const vh = view?.innerHeight ?? 800;
    const vw = view?.innerWidth ?? 540;
    const bottomPx = rect.height > 0 ? Math.max(12, Math.round(vh - rect.top + 10)) : 120;
    this.panel.style.bottom = `${bottomPx}px`;

    // Measure the visible input + submit controls and any compact adjacent native widget (e.g. timer).
    const controlRects = [surface.input, surface.submit]
      .filter((element): element is HTMLInputElement | HTMLButtonElement => element !== null)
      .map((element) => element.getBoundingClientRect())
      .filter((bounds) => bounds.width > 0 && bounds.height > 0);
    const rowRects = [...controlRects];
    const inner = surface.dock.querySelector<HTMLElement>(".ds-dock-inner") ?? surface.dock;
    if (controlRects.length > 0 && surface.input && surface.submit &&
        inner.contains(surface.input) && inner.contains(surface.submit)) {
      const rowTop = Math.min(...controlRects.map((bounds) => bounds.top));
      const rowBottom = Math.max(...controlRects.map((bounds) => bounds.bottom));
      const inputLeft = surface.input.getBoundingClientRect().left;
      for (const child of inner.children) {
        if (!(child instanceof HTMLElement) || !visible(child)) continue;
        if (child.contains(surface.input) || child.contains(surface.submit)) continue;
        const bounds = child.getBoundingClientRect();
        // Include only compact adjacent controls (e.g. circular timer), never full-width wrappers.
        if (bounds.width > 0 && bounds.width <= 120 && bounds.height > 0 &&
            bounds.right <= inputLeft + 24 &&
            bounds.top < rowBottom && bounds.bottom > rowTop) {
          rowRects.push(bounds);
        }
      }
    }

    const fallbackWidth = Math.min(540, Math.max(1, vw - 20));
    let left = (vw - fallbackWidth) / 2;
    let right = left + fallbackWidth;
    if (rowRects.length > 0) {
      const rowLeft = Math.max(0, Math.min(...rowRects.map((bounds) => bounds.left)));
      const rowRight = Math.min(vw, Math.max(...rowRects.map((bounds) => bounds.right)));
      if (rowRight > rowLeft) {
        left = rowLeft;
        right = rowRight;
      }
    }
    this.panel.style.left = `${left}px`;
    this.panel.style.transform = "none";
    this.panel.style.width = `${right - left}px`;
  }

  private ensurePanelMounted(surface: Surface): void {
    if (!this.panel) return;
    if (surface.dock) {
      if (this.panel.parentElement !== this.doc.body) {
        this.doc.body.append(this.panel);
      }
      this.positionDockPanel(surface);
    } else if (this.panel.parentElement !== surface.prompt.parentElement) {
      surface.prompt.after(this.panel);
    }
  }

  private attach(surface: Surface, source: string): void {
    this.active = surface;
    this.source = source;
    this.category = translateQuestion(source)?.category ?? "general";
    this.state.observeRound({
      sequence: ++this.sequence, sessionKey: "daily-dom", roundKey: String(++this.round), question: source,
    });
    if (!surface.input || !surface.submit) return;
    const input = surface.input;
    const submit = surface.submit;
    this.listeners = new AbortController();
    const options = { signal: this.listeners.signal };
    input.addEventListener("compositionstart", () => {
      this.composing = true;
      this.trustedDraft = null;
      this.resolveDraft();
    }, options);
    input.addEventListener("compositionend", (event) => {
      this.composing = false;
      this.trustedDraft = event.isTrusted ? input.value : null;
      this.resolveDraft(true);
    }, options);
    input.addEventListener("input", (event) => {
      if (event instanceof InputEvent && event.isComposing) this.composing = true;
      const previous = this.trustedDraft;
      this.trustedDraft = event.isTrusted && !this.composing ? input.value : null;
      if (previous !== this.trustedDraft && this.state.snapshot().draft === input.value) {
        this.state.setDraft("", this.composing);
      }
      this.resolveDraft();
    }, options);

    this.doc.defaultView?.addEventListener("click", (event) => {
      if (!this.exactNativeHandoff || !event.isTrusted || event.defaultPrevented ||
          event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          !event.composedPath().includes(submit)) return;
      try {
        this.handoffExact(surface);
      } catch {
        this.failOpen();
      }
    }, { capture: true, signal: this.listeners.signal });

    this.doc.defaultView?.addEventListener("keydown", (event) => {
      if (!event.isTrusted || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.target !== input) return;
      try {
        if (this.handleShortcut(event, surface)) return;
        if (!this.exactNativeHandoff || event.key !== "Enter" || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        this.handoffExact(surface);
      } catch {
        this.failOpen();
      }
    }, { capture: true, signal: this.listeners.signal });
    if (surface.dock) {
      const reposition = () => this.positionDockPanel(surface);
      this.doc.defaultView?.addEventListener("resize", reposition, { passive: true, signal: this.listeners.signal });
      this.doc.defaultView?.addEventListener("scroll", reposition, { passive: true, signal: this.listeners.signal });
      const ResizeObs = this.doc.defaultView?.ResizeObserver;
      if (typeof ResizeObs === "function") {
        this.dockResizeObserver = new ResizeObs(reposition);
        this.dockResizeObserver.observe(surface.dock);
        this.dockResizeObserver.observe(input);
        this.dockResizeObserver.observe(submit);
        const inner = surface.dock.querySelector(".ds-dock-inner");
        if (inner) {
          this.dockResizeObserver.observe(inner);
          for (const child of inner.children) this.dockResizeObserver.observe(child);
        }
      }
    }
    this.createPanel(surface);
  }

  private handoffExact(surface: Surface): void {
    if (!this.enabled || this.faulted || this.doc.hidden || this.composing ||
        this.active !== surface || !surface.input || !surface.submit ||
        !this.isGameRoute() || this.answerMode === "original" ||
        surface.submit.disabled || surface.submit.getAttribute("aria-disabled") === "true" ||
        surface.input.disabled || surface.input.readOnly) return;
    const draft = surface.input.value;
    const ready = this.state.readyEquivalent();
    if (!ready || this.trustedDraft !== draft || this.state.snapshot().draft !== draft) return;
    const candidates = [...this.doc.querySelectorAll(CARD)];
    if (candidates.length > 8) return;
    const current = findSurface(this.doc, candidates);
    if (!current || !sameSurface(current, surface)) return;
    const raw = this.change?.node === current.label && this.change.translated === current.label.data
      ? this.change.original : current.label.data;
    if (raw.trim() !== this.source) return;
    if (this.answerMode === "transliterate") {
      if (transliterate(draft).trim() !== ready) return;
    } else if (!this.machinePreview) {
      const local = resolveLocalAnswer(draft, this.category);
      const isSelectedTranslit = ready === transliterate(draft).trim();
      if (!isSelectedTranslit && (local.kind !== "ready" || local.equivalent !== ready)) return;
    } else if (!this.onlineEnabled && !this.bergamotEnabled && this.native.status !== "ready") {
      return;
    }
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) return;
    setter.call(surface.input, ready);
    surface.input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  private createPanel(surface: Surface): void {
    const panel = this.doc.createElement("div");
    panel.setAttribute(OWN, "");
    const isDock = Boolean(surface.dock);
    const dockStyle = isDock
      ? "position:fixed;left:50%;transform:translateX(-50%);bottom:120px;z-index:2147483640;background:rgba(7,20,34,0.94);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#e6f4fb;border:1px solid rgba(114,198,224,0.52);border-radius:4px;padding:6px 10px;width:min(calc(100vw - 20px),540px);box-shadow:0 8px 24px rgba(0,0,0,0.5);"
      : "";
    panel.style.cssText = `${dockStyle}font-family:var(--font-mono-ui,'VT323','Kr2TerminalCyr',monospace);font-size:${isDock ? "16px" : ".92em"};line-height:1.25;letter-spacing:.02em;overflow-wrap:anywhere;min-width:0;max-width:100%;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px`;
    const originalButton = this.doc.createElement("button");
    const preview = this.doc.createElement("button");
    preview.setAttribute("data-kr2-preview", "");
    const modeButton = this.doc.createElement("button");
    modeButton.setAttribute("data-kr2-answer-mode", "");
    const nativeButton = this.doc.createElement("button");
    const questionButton = this.doc.createElement("button");
    const coarse = this.doc.defaultView?.matchMedia("(any-pointer: coarse)").matches ?? false;
    for (const button of [originalButton, preview, modeButton, nativeButton, questionButton]) {
      button.type = "button";
      button.style.cssText = isDock
        ? "font:inherit;color:#e6f4fb;background:rgba(13,34,56,0.88);border:1px solid rgba(114,198,224,0.42);border-radius:3px;padding:3px 9px;max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;cursor:pointer;transition:background-color 140ms ease,border-color 140ms ease"
        : "font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:4px;padding:.22em .55em;max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;cursor:pointer";
      if (coarse) {
        button.style.minHeight = "44px";
        button.style.minWidth = "44px";
      }
      show(button, false);
    }
    if (isDock) {
      modeButton.style.borderRadius = "3px";
      modeButton.style.background = "rgba(56,189,248,0.14)";
      modeButton.style.borderColor = "rgba(114,198,224,0.58)";
      modeButton.style.color = "#bae6fd";
      modeButton.style.fontWeight = "600";
      preview.style.background = "linear-gradient(135deg,#0284c7,#0e7490)";
      preview.style.borderColor = "rgba(125,211,252,0.75)";
      preview.style.color = "#ffffff";
      preview.style.fontWeight = "600";
      preview.style.padding = "3px 10px";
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
    panel.append(originalButton, original, modeButton, preview, status, candidatesBox, nativeButton, questionButton, questionPreview);
    modeButton.addEventListener("click", (event) => {
      if (!event.isTrusted || this.active !== surface || this.doc.hidden) return;
      this.cycleMode();
      surface.input?.focus({ preventScroll: true });
    });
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
      const task = this.native.prepare();
      this.resolveDraft();
      void task.then((ready) => {
        if (this.enabled && isPlayableGameRoute(this.doc.location.pathname)) this.resolveDraft(ready);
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
      this.refresh();
      const current = this.active;
      const equivalent = this.state.readyEquivalent();
      if (!current?.input || previous !== current || this.composing ||
          snapshot.generation !== this.state.snapshot().generation ||
          current.input.value !== snapshot.draft || !equivalent || equivalent !== expected ||
          current.input.disabled || current.input.readOnly) return;
      this.insertIntoInput(current, equivalent);
    });
    this.panel = panel;
    this.modeButton = modeButton;
    this.originalButton = originalButton;
    this.original = original;
    this.preview = preview;
    this.status = status;
    this.candidatesBox = candidatesBox;
    this.nativeButton = nativeButton;
    this.questionButton = questionButton;
    this.questionPreview = questionPreview;
    this.ensurePanelMounted(surface);
  }

  private insertIntoInput(surface: Surface, value: string): void {
    if (!surface.input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (!setter) return;
    setter.call(surface.input, value);
    surface.input.dispatchEvent(new Event("input", { bubbles: true }));
    if (surface.input.isConnected && !surface.input.disabled) surface.input.focus({ preventScroll: true });
  }

  private canRemote(draft: string): boolean {
    return this.remoteEnabled && !this.doc.hidden &&
      this.isGameRoute() && this.trustedDraft === draft;
  }

  private canOnlineAnswer(draft: string): boolean {
    return this.onlineEnabled && !this.doc.hidden &&
      this.isGameRoute() && this.trustedDraft === draft;
  }

  private resolveDraft(force = false): void {
    if (!this.active?.input) return;
    const draft = this.active.input.value;
    if (force && !this.composing) this.state.setDraft("", false);
    if (this.state.snapshot().draft !== draft || force) this.collapsedCandidates = false;
    this.state.setDraft(draft, this.composing);
    if (this.answerMode !== "original" && !this.composing && /[\u0400-\u04ff]/u.test(draft) && this.state.snapshot().translation.kind === "idle") {
      const ticket = this.state.startTranslation();
      if (ticket) {
        this.machinePreview = false;
        this.machineProvider = "";
        if (this.answerMode === "transliterate") {
          const equivalent = transliterate(ticket.draft).trim();
          this.state.finishTranslation(ticket, equivalent ? { kind: "ready", equivalent } : { kind: "unavailable" });
        } else {
        const local = resolveLocalAnswer(ticket.draft, this.category);
        const translitText = transliterate(ticket.draft).trim();
        if (local.kind === "ambiguous") {
          const candidates = appendTransliterationCandidate(
            resolveLocalCandidates(ticket.draft, this.category),
            translitText,
          );
          this.state.finishTranslation(ticket, { kind: "ambiguous", candidates });
        } else if (
          local.kind !== "unavailable" ||
          (this.native.status !== "ready" &&
            !this.bergamotEnabled &&
            !this.canOnlineAnswer(ticket.draft) &&
            !this.canRemote(ticket.draft))
        ) {
          if (local.kind === "ready") {
            const localCandidates = appendTransliterationCandidate(
              [{ equivalent: local.equivalent, label: `Словарь: ${local.equivalent}`, source: "local" }],
              translitText,
            );
            this.state.finishTranslation(
              ticket,
              localCandidates.length > 1 ? { ...local, candidates: localCandidates } : local,
            );
          } else {
            this.state.finishTranslation(ticket, local);
          }
        } else {
          this.machinePreview = true;
          const isAutoMulti =
            this.workflow.provider === "auto" &&
            this.workflow.providerStrategy !== "compare" &&
            this.canOnlineAnswer(ticket.draft);
          const nativeCached = this.native.cached(ticket.draft, this.source);
          const bergamotCached = this.bergamotEnabled
            ? this.bergamot.cached("ru-en", ticket.draft, this.category)
            : null;
          const onlineCached = this.canOnlineAnswer(ticket.draft) && !this.workflow.shareQuestionContext
            ? this.online.cached("ru", "en", ticket.draft, this.category)
            : null;
          const remoteCached = this.canRemote(ticket.draft) ? this.remote.cached(ticket.draft, this.source) : null;
          if (!isAutoMulti && this.workflow.providerStrategy !== "compare" && (nativeCached !== null || bergamotCached !== null || onlineCached !== null || remoteCached !== null)) {
            this.machineProvider = nativeCached !== null
              ? "browser-native"
              : bergamotCached !== null
                ? BERGAMOT_ID
                : onlineCached !== null
                  ? (onlineCached.provider || ONLINE_MULTI_ID)
                  : MYMEMORY_ID;
            const eq = nativeCached ?? bergamotCached ?? onlineCached?.text ?? remoteCached ?? "";
            const singleCandidates = appendTransliterationCandidate(
              [{ equivalent: eq, label: `${providerDisplayName(this.machineProvider)}: ${eq}`, source: this.machineProvider }],
              translitText,
            );
            this.state.finishTranslation(ticket, {
              kind: "ready",
              equivalent: eq,
              ...(singleCandidates.length > 1 ? { candidates: singleCandidates } : {}),
            });
          } else {
            this.scheduleMachine(ticket, this.source);
          }
        }
        }
      }
    }
    const result = this.state.snapshot().translation;
    const candidates = result.kind === "ambiguous" || result.kind === "ready" ? (result.candidates ?? []) : [];
    this.renderDraft(this.state.readyEquivalent(),
      result.kind === "ambiguous" ? (this.machinePreview ? "Выберите вариант перевода" : "Неоднозначное название — уточните год") :
      result.kind === "pending" ? (this.workflow.providerStrategy === "compare" ? "Сравнение переводов…" : "Перевод ответа…") :
      result.kind === "unavailable" ? (this.machinePreview ? "Перевод недоступен" : "Локальное соответствие не найдено") : "",
      candidates);
  }

  private scheduleMachine(ticket: TranslationTicket, question: string): void {
    const timer = setTimeout(() => {
      ticket.signal.removeEventListener("abort", cancel);
      if (ticket.signal.aborted) return;
      const translitText = transliterate(ticket.draft).trim();
      if (this.workflow.providerStrategy === "compare") {
        const localStart = performance.now();
        const local = this.failover.translate({ text: ticket.draft, question }, ticket.signal, new Set<string>()).then((result) =>
          result ? [{ text: result.text, provider: result.provider, elapsedMs: performance.now() - localStart }] : []);
        const online = this.canOnlineAnswer(ticket.draft) ? this.online.compare(ticket.draft, this.category, this.workflow.compareProviders, ticket.signal, this.questionContext()) : Promise.resolve([]);
        void Promise.all([local, online]).then(([localResults, onlineResults]) => {
          const base = compareCandidates([...localResults, ...onlineResults].map((item) => ({ ...item, provider: providerDisplayName(item.provider) })), this.workflow.selectionPolicy);
          const result = (base.kind === "ready" || base.kind === "ambiguous") && base.candidates
            ? { ...base, candidates: appendTransliterationCandidate(base.candidates, translitText) }
            : base;
          if (this.state.finishTranslation(ticket, result)) {
            this.machineProvider = "";
            this.resolveDraft();
          }
        }, () => { if (this.state.finishTranslation(ticket, { kind: "unavailable" })) this.resolveDraft(); });
        return;
      }
      if (this.workflow.provider === "auto" && this.canOnlineAnswer(ticket.draft)) {
        const onlineOrder = resolveOnlineProviderOrder(this.workflow);
        const localStart = performance.now();
        const local = this.failover.translate({ text: ticket.draft, question }, ticket.signal, new Set<string>()).then((result) =>
          result ? [{ text: result.text, provider: result.provider, elapsedMs: performance.now() - localStart }] : []);
        const online = this.online.compare(ticket.draft, this.category, onlineOrder, ticket.signal, this.questionContext(), onlineOrder.length);
        const preferredLabels = [
          ...onlineOrder.map((id) => providerDisplayName(id)),
          providerDisplayName(BERGAMOT_ID),
          providerDisplayName("browser-native"),
        ];
        void Promise.all([local, online]).then(([localResults, onlineResults]) => {
          const measured = [...onlineResults, ...localResults].map((item) => ({
            ...item,
            provider: providerDisplayName(item.provider),
          }));
          const ranked = rankAutoCandidates(measured, preferredLabels, translitText);
          if (this.state.finishTranslation(ticket, ranked.result)) {
            this.machineProvider = ranked.bestProvider;
            this.resolveDraft();
          }
        }, () => {
          if (this.state.finishTranslation(ticket, { kind: "unavailable" })) this.resolveDraft();
        });
        return;
      }
      const allowedRemote = new Set<string>();
      if (this.canOnlineAnswer(ticket.draft)) allowedRemote.add(ONLINE_MULTI_ID);
      // The online broker already includes MyMemory; do not retry the same service twice.
      if (!allowedRemote.has(ONLINE_MULTI_ID) && this.canRemote(ticket.draft)) allowedRemote.add(MYMEMORY_ID);
      void this.failover.translate({ text: ticket.draft, question }, ticket.signal, allowedRemote, allowedRemote.has(ONLINE_MULTI_ID) ? 1800 : 800).then((result) => {
        if (result === null) {
          if (this.state.finishTranslation(ticket, { kind: "unavailable" })) this.resolveDraft();
          return;
        }
        const provider = result.provider === ONLINE_MULTI_ID
          ? (this.lastOnlineProvider || ONLINE_MULTI_ID)
          : result.provider;
        const singleCandidates = appendTransliterationCandidate(
          [{ equivalent: result.text, label: `${providerDisplayName(provider)}: ${result.text}`, source: provider }],
          translitText,
        );
        if (this.state.finishTranslation(ticket, {
          kind: "ready",
          equivalent: result.text,
          ...(singleCandidates.length > 1 ? { candidates: singleCandidates } : {}),
        })) {
          this.machineProvider = provider;
          this.resolveDraft();
        }
      }, () => {
        if (this.state.finishTranslation(ticket, { kind: "unavailable" })) this.resolveDraft();
      });
    }, this.native.status === "ready" || this.bergamotEnabled ? 70 : 100);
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
    const selectedCandidate = equivalent !== null ? candidates.find((c) => c.equivalent === equivalent) : undefined;
    const isTranslitSelected = this.answerMode === "transliterate" || selectedCandidate?.source === "transliterate";
    const providerLabel = this.machineProvider
      ? (this.machineProvider === "transliterate" ? "Транслит" : providerDisplayName(this.machineProvider) !== "Перевод" ? providerDisplayName(this.machineProvider) : this.machineProvider)
      : "Машинный перевод";
    const machineLabel = `${providerLabel}: `;
    const label = equivalent === null ? "" : `${isTranslitSelected ? "Транслит: " : this.machinePreview ? machineLabel : "Использовать: "}${equivalent}`;
    if (this.modeButton) {
      const title = ANSWER_MODE_LABELS[this.answerMode];
      if (this.modeButton.textContent !== title) this.modeButton.textContent = title;
      this.modeButton.title = `Режим ответа (${this.workflow.hotkeys.mode})`;
      show(this.modeButton, !!this.active?.input?.value || this.answerMode !== "auto");
    }
    if (this.preview.textContent !== label) this.preview.textContent = label;
    const onlineOrder = resolveOnlineProviderOrder(this.workflow);
    const primary = onlineOrder[0];
    const reserve = this.machinePreview && this.workflow.providerStrategy !== "compare" && this.workflow.provider !== "auto" && primary &&
      this.machineProvider && this.machineProvider !== primary &&
      onlineOrder.some((id) => id === this.machineProvider);
    this.preview.title = reserve ? `Резервный переводчик: ${providerDisplayName(primary)} → ${providerDisplayName(this.machineProvider)}` : "";
    const status = message || (reserve && equivalent !== null ? "Резерв" : "");
    show(this.status, !!status);
    if (this.status.textContent !== status) this.status.textContent = status;
    if (this.candidatesBox) {
      const nonTranslitCount = candidates.filter((c) => c.source !== "transliterate").length;
      const visibleCandidates =
        equivalent !== null &&
        this.workflow.providerStrategy !== "compare" &&
        nonTranslitCount <= 1
          ? candidates.filter((c) => c.equivalent !== equivalent)
          : candidates;
      const key = JSON.stringify([visibleCandidates.map((c) => [c.equivalent, c.label]), equivalent]);
      if (this.candidatesBox.dataset.kr2Key !== key) {
        this.candidatesBox.dataset.kr2Key = key;
        this.candidatesBox.replaceChildren();
        const coarse = this.doc.defaultView?.matchMedia("(any-pointer: coarse)").matches ?? false;
        for (const candidate of visibleCandidates) {
          const btn = this.doc.createElement("button");
          btn.type = "button";
          btn.textContent = this.machinePreview || candidate.source === "transliterate" || candidate.source === "local"
            ? candidate.label
            : `Выбрать: ${candidate.label}`;
          btn.setAttribute("data-kr2-candidate", "");
          btn.setAttribute("aria-pressed", String(equivalent === candidate.equivalent));
          btn.style.cssText = "font:inherit;color:inherit;background:rgba(13,34,56,0.72);border:1px solid rgba(114,198,224,0.42);border-radius:3px;padding:2px 8px;max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;touch-action:manipulation;cursor:pointer;font-weight:500";
          if (equivalent === candidate.equivalent) { btn.style.background = "rgba(56,189,248,.26)"; btn.style.borderColor = "#7dd3fc"; btn.style.fontWeight = "600"; }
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
            if (!current?.input || previous !== current ||
                snapshot.generation !== this.state.snapshot().generation ||
                current.input.value !== snapshot.draft ||
                current.input.disabled || current.input.readOnly) return;
            if (this.machinePreview || candidate.source === "transliterate" || candidate.source === "local") {
              if (this.state.selectEquivalent(candidate.equivalent)) {
                if (candidate.source) this.machineProvider = candidate.source;
                this.resolveDraft();
              }
              current.input.focus({ preventScroll: true });
            } else this.insertIntoInput(current, candidate.equivalent);
          });
          this.candidatesBox.append(btn);
        }
      }
      show(this.candidatesBox, visibleCandidates.length > 0 && !this.collapsedCandidates);
    }
    const nativeStatus = this.native.status;
    const showSetup = !this.onlineEnabled && nativeStatus !== "unsupported" && nativeStatus !== "ready";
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
    const eligible = !!result.source && !!this.active &&
      !this.change && this.enabled && !this.doc.hidden && isPlayableGameRoute(this.doc.location.pathname);
    const nativeSupported = eligible && !this.onlineEnabled && !this.bergamotEnabled && result.model !== "unsupported";
    const showButton = nativeSupported && (result.model !== "ready" || result.outcome === "unavailable");
    show(this.questionButton, showButton);
    this.questionButton.disabled = result.model === "preparing";
    const buttonText = result.model === "preparing" ? "Подготовка перевода вопроса…" :
      result.model === "failed" || result.outcome === "unavailable" ? "Повторить перевод вопроса" : "Подготовить перевод вопросов";
    if (this.questionButton.textContent !== buttonText) this.questionButton.textContent = buttonText;
    const text = eligible && result.outcome === "pending" ? "Перевод вопроса…" : "";
    show(this.questionPreview, !!text);
    if (this.questionPreview.textContent !== text) this.questionPreview.textContent = text;
    this.renderPanelVisibility();
  }

  private renderPanelVisibility(): void {
    if (!this.panel) return;
    const hasVisibleChild = [...this.panel.children].some(
      (child) => child instanceof HTMLElement && !child.hidden,
    );
    this.panel.style.display = hasVisibleChild ? "flex" : "none";
    if (hasVisibleChild && this.active?.dock) {
      this.positionDockPanel(this.active);
    }
  }

  private syncInputPlaceholder(surface: Surface): void {
    const input = surface.input;
    if (!input || this.displayMode === "original") {
      this.restoreInputPlaceholder();
      return;
    }
    if (this.placeholderChange?.input === input && input.placeholder === this.placeholderChange.translated) {
      return;
    }
    this.restoreInputPlaceholder();
    const original = input.placeholder;
    const translated = INPUT_PLACEHOLDERS.get(original.trim().toLowerCase());
    if (!translated || translated === original) return;
    this.placeholderChange = { input, original, translated };
    input.placeholder = translated;
  }

  private restoreInputPlaceholder(): void {
    const change = this.placeholderChange;
    this.placeholderChange = undefined;
    if (change && change.input.placeholder === change.translated) {
      change.input.placeholder = change.original;
    }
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
    this.dockResizeObserver?.disconnect();
    this.dockResizeObserver = undefined;
    this.restorePrompt();
    this.restoreInputPlaceholder();
    this.promptOriginal?.remove();
    this.promptOriginal = undefined;
    this.verdict.restoreAll();
    this.panel?.remove();
    this.panel = undefined;
    this.modeButton = undefined;
    this.collapsedCandidates = false;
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
    this.online.reset();
    this.remote.reset();
    this.failover.reset();
  }
}
