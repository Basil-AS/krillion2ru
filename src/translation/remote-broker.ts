import { isSinglePlayerGameRoute } from "../adapters/krillion/registry";
import { fetchMyMemory, MyMemoryBudget, validRemoteDraft } from "./mymemory";

type Sender = Readonly<{ id?: string; url?: string; frameId?: number }>;

export function isKrillionGameSender(sender: Sender | undefined, extensionId: string): boolean {
  if (!sender || sender.id !== extensionId || sender.frameId !== 0 || !sender.url) return false;
  try {
    const url = new URL(sender.url);
    return url.origin === "https://krillion.io" && isSinglePlayerGameRoute(url.pathname) &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export const isDailySender = isKrillionGameSender;

// Only the extension-owned background instantiates this broker. It has no
// general URL-fetch capability; authorization is checked on every request.
export class MyMemoryBroker {
  private active?: AbortController;
  private readonly budget = new MyMemoryBudget();

  constructor(
    private readonly authorized: () => Promise<boolean>,
    private readonly translate = fetchMyMemory,
  ) {}

  async request(text: unknown, signal: AbortSignal): Promise<string | null> {
    if (signal.aborted || this.active || !validRemoteDraft(text)) return null;
    const controller = new AbortController();
    this.active = controller;
    const deadline = AbortSignal.any([signal, controller.signal, AbortSignal.timeout(800)]);
    try {
      if (!await this.authorized() || deadline.aborted || !this.budget.allow(text)) return null;
      const result = await this.translate(text, deadline);
      return deadline.aborted ? null : result;
    } catch {
      return null;
    } finally {
      if (this.active === controller) this.active = undefined;
    }
  }

  revoke(): void {
    // Do not release an unfinished slot prematurely. In the unlikely case
    // of a broken fetch promise, fail closed rather than queue more traffic.
    this.active?.abort();
  }
}
