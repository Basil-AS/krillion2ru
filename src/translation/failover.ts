// Generic translation only. Exact entity matches and ambiguity are handled
// before this layer. Providers are explicitly configured, not auto-discovered.
export type TranslationRequest = Readonly<{ text: string; question: string }>;
export interface TranslationProvider {
  readonly id: string;
  readonly privacy: "local" | "remote";
  ready(): boolean;
  // Composite brokers manage individual circuits and need a larger share.
  managesHealth?: boolean;
  budgetWeight?: number;
  translate(request: TranslationRequest, signal: AbortSignal, budgetMs: number): Promise<string | null>;
}

export type ProviderResult = Readonly<{ provider: string; text: string }>;
type Health = { busy: boolean; failures: number; retryAt: number };
type Attempt = Readonly<{ kind: "ok"; value: string }> |
  Readonly<{ kind: "failed" | "aborted" | "skipped" }>;

function validOutput(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1024 ||
      !/[A-Za-z]/u.test(value) || /[\u0400-\u04ff]/u.test(value)) return false;
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 32 || code === 127) return false;
  }
  return true;
}

const FAILURE_LIMIT = 2;
const COOLDOWN = 30_000;

// One overall budget, sequential fallback, at most one unfinished call per
// provider. No parallel races, hidden retries, or automatic remote consent.
export class TranslationFailover {
  private readonly health = new Map<string, Health>();
  private generation = 0;

  constructor(private readonly providers: readonly TranslationProvider[]) {
    for (const provider of providers) {
      if (this.health.has(provider.id)) throw new Error("Duplicate provider ID");
      this.health.set(provider.id, { busy: false, failures: 0, retryAt: 0 });
    }
  }

  async translate(
    request: TranslationRequest,
    signal: AbortSignal,
    allowedRemote: ReadonlySet<string> = new Set(),
    budgetMs = 800,
  ): Promise<ProviderResult | null> {
    if (signal.aborted || !request.text.trim() || request.text.length > 1024 ||
        request.question.length > 4096 || !Number.isFinite(budgetMs) || budgetMs <= 0) return null;
    const deadline = performance.now() + Math.min(budgetMs, 1800);
    const generation = this.generation;
    const eligible = (provider: TranslationProvider) => {
      if (generation !== this.generation || signal.aborted ||
          (provider.privacy === "remote" && !allowedRemote.has(provider.id))) return false;
      try {
        return provider.ready();
      } catch {
        return false;
      }
    };
    const candidates = this.providers.filter((provider) => {
      const health = this.health.get(provider.id);
      return !!health && !health.busy && health.retryAt <= Date.now() && eligible(provider);
    });
    for (const [index, provider] of candidates.entries()) {
      if (signal.aborted || generation !== this.generation) return null;
      // Recheck because another request may have started during a previous attempt.
      const health = this.health.get(provider.id);
      if (!health || health.busy || health.retryAt > Date.now()) continue;
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) return null;
      const weight = (p: TranslationProvider) => Math.max(1, Math.min(4, p.budgetWeight ?? 1));
      const remainingWeight = candidates.slice(index).reduce((sum, p) => sum + weight(p), 0);
      const slice = Math.max(1, Math.floor(remaining * weight(provider) / remainingWeight));
      const result = await this.attempt(provider, health, request, signal, slice,
        () => eligible(provider));
      if (signal.aborted || generation !== this.generation || result.kind === "aborted") return null;
      if (result.kind === "skipped") continue;
      if (result.kind === "ok") {
        health.failures = 0;
        health.retryAt = 0;
        return { provider: provider.id, text: result.value };
      }
      if (!provider.managesHealth) {
        health.failures += 1;
        if (health.failures >= FAILURE_LIMIT) health.retryAt = Date.now() + COOLDOWN;
      }
    }
    return null;
  }

  private attempt(
    provider: TranslationProvider,
    health: Health,
    request: TranslationRequest,
    parent: AbortSignal,
    milliseconds: number,
    eligible: () => boolean,
  ): Promise<Attempt> {
    if (parent.aborted) return Promise.resolve({ kind: "aborted" });
    health.busy = true;
    const controller = new AbortController();
    return new Promise((resolve) => {
      let finished = false;
      const timer = setTimeout(() => {
        controller.abort();
        finish({ kind: "failed" });
      }, milliseconds);
      const cancel = () => {
        controller.abort();
        finish({ kind: "aborted" });
      };
      function finish(result: Attempt): void {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        parent.removeEventListener("abort", cancel);
        resolve(result);
      }
      parent.addEventListener("abort", cancel, { once: true });
      // Keep the slot occupied until the actual provider promise settles.
      // A broken provider ignoring abort cannot accumulate further requests.
      void Promise.resolve().then(() => {
        if (controller.signal.aborted) return null;
        // Availability and consent may change while a previous provider
        // is pending. Recheck at invocation, not only during selection.
        if (!eligible()) {
          finish({ kind: "skipped" });
          return null;
        }
        return provider.translate(request, controller.signal, milliseconds);
      }).then((value) => {
        if (validOutput(value) && !controller.signal.aborted) {
          finish({ kind: "ok", value: value.trim() });
        } else {
          finish({ kind: parent.aborted ? "aborted" : "failed" });
        }
      }, () => {
        finish({ kind: parent.aborted ? "aborted" : "failed" });
      }).finally(() => {
        health.busy = false;
      });
    });
  }

  // Clear circuit history on explicit re-enable, without releasing unfinished
  // calls. Callers must also cancel their own tickets on disable/navigation.
  reset(): void {
    this.generation += 1;
    for (const health of this.health.values()) {
      health.failures = 0;
      health.retryAt = 0;
    }
  }
}
