import { afterEach, describe, expect, it, vi } from "vitest";
import { TranslationFailover, type TranslationProvider } from "../../src/translation/failover";

const request = { text: "пример", question: "fixture" };
function provider(id: string, value: string | null, privacy: "local" | "remote" = "local") {
  return {
    id, privacy,
    ready: vi.fn(() => true),
    translate: vi.fn(async (_request: typeof request, _signal: AbortSignal) => value),
  };
}
const signal = () => new AbortController().signal;
afterEach(() => vi.useRealTimers());

describe("bounded translation failover", () => {
  it("uses the first successful local provider without calling the next", async () => {
    const a = provider("a", "first");
    const b = provider("b", "second");
    const chain = new TranslationFailover([a, b]);
    expect(await chain.translate(request, signal())).toEqual({ provider: "a", text: "first" });
    expect(b.translate).not.toHaveBeenCalled();
  });

  it("falls back after synchronous exceptions, rejection and invalid output", async () => {
    const a = provider("a", null);
    a.translate.mockImplementationOnce(() => { throw Error("failure"); });
    const b = provider("b", null);
    b.translate.mockRejectedValueOnce(Error("offline"));
    const c = provider("c", "пример");
    const d = provider("d", "valid");
    const chain = new TranslationFailover([a, b, c, d]);
    expect(await chain.translate(request, signal())).toEqual({ provider: "d", text: "valid" });
  });

  it("never invokes a remote provider without explicit consent", async () => {
    const a = provider("a", null);
    const remote = provider("remote", "example", "remote");
    const chain = new TranslationFailover([a, remote]);
    expect(await chain.translate(request, signal())).toBeNull();
    expect(remote.ready).not.toHaveBeenCalled();
    expect(remote.translate).not.toHaveBeenCalled();
    expect(await chain.translate(request, signal(), new Set(["remote"]))).toEqual({
      provider: "remote", text: "example",
    });
  });

  it("skips a provider with a failed availability probe", async () => {
    const a = provider("a", "wrong");
    a.ready.mockImplementationOnce(() => { throw Error("not available"); });
    const b = provider("b", "valid");
    expect(await new TranslationFailover([a, b]).translate(request, signal())).toEqual({
      provider: "b", text: "valid",
    });
    expect(a.translate).not.toHaveBeenCalled();
  });

  it("reserves time for fallback and does not repeat a stuck provider", async () => {
    vi.useFakeTimers();
    const a = provider("a", null);
    a.translate.mockImplementation(() => new Promise(() => {}));
    const b = provider("b", "valid");
    const chain = new TranslationFailover([a, b]);
    const pending = chain.translate(request, signal());
    await vi.advanceTimersByTimeAsync(800);
    expect(await pending).toEqual({ provider: "b", text: "valid" });
    expect(a.translate.mock.calls[0]?.[1].aborted).toBe(true);
    expect(await chain.translate(request, signal())).toEqual({ provider: "b", text: "valid" });
    expect(a.translate).toHaveBeenCalledTimes(1);
  });

  it("stops at cancellation and ignores a late result without trying fallback", async () => {
    const a = provider("a", null);
    let resolveLate: ((value: string) => void) | undefined;
    a.translate.mockImplementationOnce(() => new Promise((resolve) => { resolveLate = resolve; }));
    const b = provider("b", "valid");
    const chain = new TranslationFailover([a, b]);
    const controller = new AbortController();
    const pending = chain.translate(request, controller.signal);
    await Promise.resolve();
    controller.abort();
    expect(await pending).toBeNull();
    resolveLate?.("late");
    await Promise.resolve();
    expect(b.translate).not.toHaveBeenCalled();
  });

  it("opens a circuit after consecutive failures and permits a later probe", async () => {
    vi.useFakeTimers();
    const a = provider("a", null);
    const b = provider("b", "fallback");
    const chain = new TranslationFailover([a, b]);
    await chain.translate(request, signal());
    await chain.translate(request, signal());
    await chain.translate(request, signal());
    expect(a.translate).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 30_001);
    a.translate.mockResolvedValueOnce("recovered");
    expect(await chain.translate(request, signal())).toEqual({ provider: "a", text: "recovered" });
  });

  it("delegates the larger budget and individual circuit state to a composite broker", async () => {
    const online = {
      id: "online", privacy: "remote" as const, managesHealth: true, budgetWeight: 3,
      ready: () => true,
      translate: vi.fn(async (_request: typeof request, _signal: AbortSignal, _budgetMs: number): Promise<string | null> => null),
    };
    const local = provider("local", null);
    const chain = new TranslationFailover([online, local]);
    const consent = new Set(["online"]);
    await chain.translate(request, signal(), consent, 1800);
    await chain.translate(request, signal(), consent, 1800);
    online.translate.mockResolvedValueOnce("recovered");
    expect(await chain.translate(request, signal(), consent, 1800)).toEqual({ provider: "online", text: "recovered" });
    expect(online.translate).toHaveBeenCalledTimes(3);
    expect(online.translate.mock.calls[0]?.[2]).toBeGreaterThan(1200);
  });

  it("returns unavailable within the total budget if all providers hang", async () => {
    vi.useFakeTimers();
    const a = provider("a", null);
    const b = provider("b", null);
    for (const p of [a, b]) p.translate.mockImplementation(() => new Promise(() => {}));
    const pending = new TranslationFailover([a, b]).translate(request, signal());
    await vi.advanceTimersByTimeAsync(800);
    expect(await pending).toBeNull();
  });

  it("does not call a fallback whose readiness or consent disappeared during the first attempt", async () => {
    const a = provider("a", null);
    const unavailable = provider("unavailable", "wrong");
    const remote = provider("remote", "wrong", "remote");
    const b = provider("b", "valid");
    const consent = new Set(["remote"]);
    a.translate.mockImplementationOnce(async () => {
      unavailable.ready.mockReturnValue(false);
      consent.delete("remote");
      return null;
    });
    const chain = new TranslationFailover([a, unavailable, remote, b]);
    expect(await chain.translate(request, signal(), consent)).toEqual({ provider: "b", text: "valid" });
    expect(unavailable.translate).not.toHaveBeenCalled();
    expect(remote.translate).not.toHaveBeenCalled();
  });

  it("invalidates old results on reset without releasing a busy provider", async () => {
    const a = provider("a", null);
    const b = provider("b", "valid");
    let complete: ((value: string) => void) | undefined;
    a.translate.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const chain = new TranslationFailover([a, b]);
    const old = chain.translate(request, signal());
    await Promise.resolve();
    chain.reset();
    expect(await chain.translate(request, signal())).toEqual({ provider: "b", text: "valid" });
    expect(a.translate).toHaveBeenCalledTimes(1);
    complete?.("stale");
    expect(await old).toBeNull();
    expect(b.translate).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicated provider identities", () => {
    const a: TranslationProvider = provider("a", null);
    expect(() => new TranslationFailover([a, a])).toThrow();
  });
});
