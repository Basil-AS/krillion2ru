import { browser } from "wxt/browser";
import { MYMEMORY_PORT, validRemoteDraft } from "./mymemory";

type Entry = Readonly<{ text: string; expires: number }>;

function request(text: string, signal: AbortSignal): Promise<string | null> {
  if (signal.aborted || !validRemoteDraft(text)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const port = browser.runtime.connect({ name: MYMEMORY_PORT });
      let finished = false;
      const abort = () => finish(null);
      function finish(value: string | null): void {
        if (finished) return;
        finished = true;
        signal.removeEventListener("abort", abort);
        try { port.disconnect(); } catch { /* disconnected */ }
        resolve(value);
      }
      signal.addEventListener("abort", abort, { once: true });
      port.onDisconnect.addListener(() => finish(null));
      port.onMessage.addListener((message: unknown) => {
        if (signal.aborted || typeof message !== "object" || message === null ||
            !("text" in message) || typeof message.text !== "string" ||
            message.text.length > 1024) {
          finish(null);
          return;
        }
        finish(message.text);
      });
      if (signal.aborted) finish(null);
      else {
        try { port.postMessage({ text }); } catch { finish(null); }
      }
    } catch {
      resolve(null);
    }
  });
}

// Cache only previously granted remote results, in tab-local RAM. The caller
// clears it and cancels its ticket immediately when the user opts out.
export class RemoteAnswerTranslator {
  private readonly cache = new Map<string, Entry>();
  private generation = 0;

  cached(text: string, question: string): string | null {
    if (!validRemoteDraft(text) || question.length > 4096) return null;
    const key = JSON.stringify([text, question]);
    const entry = this.cache.get(key);
    if (!entry) return null;
    this.cache.delete(key);
    if (entry.expires <= Date.now()) return null;
    this.cache.set(key, entry);
    return entry.text;
  }

  async translate(text: string, question: string, signal: AbortSignal): Promise<string | null> {
    if (signal.aborted || !validRemoteDraft(text) || question.length > 4096) return null;
    const cached = this.cached(text, question);
    if (cached !== null) return cached;
    const generation = this.generation;
    const result = await request(text, signal);
    if (result === null || signal.aborted || generation !== this.generation) return null;
    const key = JSON.stringify([text, question]);
    this.cache.delete(key);
    this.cache.set(key, { text: result, expires: Date.now() + 600_000 });
    while (this.cache.size > 64) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
    return result;
  }

  reset(): void {
    this.generation += 1;
    this.cache.clear();
  }
}
