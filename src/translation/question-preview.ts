import { NativeTextTranslator, type NativeStatus } from "./native";

type Outcome = "idle" | "pending" | "ready" | "unavailable";

export type QuestionPreview = Readonly<{
  source: string | null;
  model: NativeStatus;
  outcome: Outcome;
  text: string | null;
}>;

function eligible(source: string | null): source is string {
  return source !== null && source.length <= 4096 && /[A-Za-z]/u.test(source) &&
    !/[\u0400-\u04ff]/u.test(source);
}

// Translates visible EN -> RU question text when no local template matches.
// Supports Chrome Native Translator, local Bergamot WASM, and opt-in/default multi-provider online translation.
export class QuestionPreviewController {
  private source: string | null = null;
  private outcome: Outcome = "idle";
  private text: string | null = null;
  private pending?: AbortController;
  private bergamotEnabled = false;
  private onlineEnabled = false;

  constructor(
    private readonly changed: () => void,
    private readonly model = new NativeTextTranslator(undefined, "en-ru"),
    private readonly bergamot?: (source: string, signal: AbortSignal) => Promise<string | null>,
    private readonly online?: (source: string, signal: AbortSignal) => Promise<string | null>,
  ) {}

  setBergamotEnabled(enabled: boolean): void {
    if (enabled === this.bergamotEnabled) return;
    this.bergamotEnabled = enabled;
    if (this.source && this.outcome !== "ready") {
      this.cancel();
      this.start();
      this.changed();
    }
  }

  setOnlineEnabled(enabled: boolean): void {
    if (enabled === this.onlineEnabled) return;
    this.onlineEnabled = enabled;
    if (this.source && this.outcome !== "ready") {
      this.cancel();
      this.start();
      this.changed();
    }
  }

  snapshot(): QuestionPreview {
    return { source: this.source, model: this.model.status, outcome: this.outcome, text: this.text };
  }

  setSource(source: string | null): void {
    const next = eligible(source) ? source : null;
    if (next === this.source) return;
    this.cancel();
    this.source = next;
    this.start();
    this.changed();
  }

  // Call only in the trusted UI click, without an intervening await.
  activate(): void {
    if (!this.source || this.model.status === "preparing" || this.outcome === "pending") return;
    if (this.model.status === "unsupported") {
      if ((this.bergamotEnabled && this.bergamot) || (this.onlineEnabled && this.online)) {
        this.cancel();
        this.start();
        this.changed();
      }
      return;
    }
    if (this.model.status === "ready") {
      if (this.outcome !== "unavailable") return;
      this.cancel();
      this.start();
      this.changed();
      return;
    }
    const task = this.model.prepare();
    this.changed();
    void task.then(() => {
      this.start();
      this.changed();
    });
  }

  private start(): void {
    const source = this.source;
    if (!source || this.outcome !== "idle") return;

    const canNative = this.model.status === "ready";
    const canBergamot = this.bergamotEnabled && !!this.bergamot;
    const canOnline = this.onlineEnabled && !!this.online;
    if (!canNative && !canBergamot && !canOnline) return;

    if (canNative) {
      const cached = this.model.cached(source, "");
      if (cached !== null) {
        this.outcome = "ready";
        this.text = cached;
        return;
      }
    }

    const controller = new AbortController();
    this.pending = controller;
    this.outcome = "pending";

    void this.runCascade(source, controller.signal, canNative, canBergamot, canOnline).then(
      (text) => this.finish(controller, text),
      () => this.finish(controller, null),
    );
  }

  private async runCascade(
    source: string,
    signal: AbortSignal,
    canNative: boolean,
    canBergamot: boolean,
    canOnline: boolean,
  ): Promise<string | null> {
    if (canNative && !signal.aborted) {
      const out = await this.model.translate(source, "", signal).catch(() => null);
      if (out !== null) return out;
    }
    if (canBergamot && this.bergamot && !signal.aborted) {
      const out = await this.bergamot(source, signal).catch(() => null);
      if (out !== null) return out;
    }
    if (canOnline && this.online && !signal.aborted) {
      const out = await this.online(source, signal).catch(() => null);
      if (out !== null) return out;
    }
    return null;
  }

  private finish(controller: AbortController, text: string | null): void {
    if (this.pending !== controller || controller.signal.aborted) return;
    this.pending = undefined;
    this.text = text;
    this.outcome = text === null ? "unavailable" : "ready";
    this.changed();
  }

  private cancel(): void {
    this.pending?.abort();
    this.pending = undefined;
    this.outcome = "idle";
    this.text = null;
  }

  reset(): void {
    this.cancel();
    this.source = null;
    this.model.reset();
    this.changed();
  }
}
