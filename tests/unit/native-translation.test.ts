import { afterEach, describe, expect, it, vi } from "vitest";
import { detectNativeTranslator, NativeAnswerTranslator, type NativeInstance } from "../../src/translation/native";

function fake() {
  const translate = vi.fn(async (_text: string, _options: { signal: AbortSignal }) => "example");
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ translate, destroy }));
  return { create, translate, destroy, factory: { create } };
}
function signal(): AbortSignal {
  return new AbortController().signal;
}
afterEach(() => vi.useRealTimers());

describe("native translation", () => {
  it("feature detects without creating/downloading a model", async () => {
    const f = fake();
    expect(detectNativeTranslator({})).toBeUndefined();
    expect(detectNativeTranslator({ Translator: { create: 1 } })).toBeUndefined();
    const native = new NativeAnswerTranslator(detectNativeTranslator({ Translator: f.factory }));
    expect(native.status).toBe("idle");
    expect(await native.translate("пример", "question", signal())).toBeNull();
    expect(f.create).not.toHaveBeenCalled();
    const unsupported = new NativeAnswerTranslator(detectNativeTranslator({}));
    expect(unsupported.status).toBe("unsupported");
  });
  it("creates only once for a concurrent explicit preparation", async () => {
    const f = fake();
    const native = new NativeAnswerTranslator(f.factory);
    const first = native.prepare();
    expect(native.status).toBe("preparing");
    expect(native.prepare()).toBe(first);
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(f.create).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: "ru", targetLanguage: "en" }));
    expect(await first).toBe(true);
    expect(native.status).toBe("ready");
    native.reset();
    expect(f.destroy).toHaveBeenCalledTimes(1);
    expect(native.status).toBe("idle");
  });
  it("caches exact text with question context, TTL and a bounded LRU", async () => {
    vi.useFakeTimers();
    const f = fake();
    const native = new NativeAnswerTranslator(f.factory);
    await native.prepare();
    expect(await native.translate("пример", "q1", signal())).toBe("example");
    expect(native.cached("пример", "q1")).toBe("example");
    expect(await native.translate("пример", "q1", signal())).toBe("example");
    expect(f.translate).toHaveBeenCalledTimes(1);
    expect(await native.translate("пример", "q2", signal())).toBe("example");
    expect(f.translate).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 600_001);
    expect(native.cached("пример", "q1")).toBeNull();
    for (let i = 0; i < 65; i++) await native.translate(`текст ${i}`, "q", signal());
    expect(native.cached("текст 0", "q")).toBeNull();
    expect(native.cached("текст 64", "q")).toBe("example");
    native.reset();
    expect(native.cached("текст 64", "q")).toBeNull();
  });
  it("rejects untranslated, oversized, empty and invalid outputs", async () => {
    const f = fake();
    const native = new NativeAnswerTranslator(f.factory);
    await native.prepare();
    for (const bad of ["пример", "", "abc\nxyz", "x".repeat(1025), "example пример"]) {
      f.translate.mockResolvedValueOnce(bad);
      expect(await native.translate("пример", "q", signal())).toBeNull();
    }
    expect(native.cached("пример", "q")).toBeNull();
    expect(await native.translate("x".repeat(1025), "q", signal())).toBeNull();
    native.reset();
  });
  it("aborts pending translation and never caches the late value", async () => {
    const f = fake();
    let complete: ((value: string) => void) | undefined;
    f.translate.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const native = new NativeAnswerTranslator(f.factory);
    await native.prepare();
    const controller = new AbortController();
    const pending = native.translate("пример", "q", controller.signal);
    controller.abort();
    expect(await pending).toBeNull();
    complete?.("late");
    await Promise.resolve();
    expect(native.cached("пример", "q")).toBeNull();
    native.reset();
  });
  it("bounds a provider that ignores cancellation", async () => {
    vi.useFakeTimers();
    const f = fake();
    f.translate.mockImplementationOnce(() => new Promise(() => {}));
    const native = new NativeAnswerTranslator(f.factory);
    await native.prepare();
    const pending = native.translate("пример", "q", signal());
    await vi.advanceTimersByTimeAsync(800);
    expect(await pending).toBeNull();
    expect(f.translate.mock.calls[0]?.[1].signal.aborted).toBe(true);
    native.reset();
  });
  it("does not accumulate work on a model that ignores cancellation", async () => {
    vi.useFakeTimers();
    const f = fake();
    let complete: ((value: string) => void) | undefined;
    f.translate.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const native = new NativeAnswerTranslator(f.factory);
    await native.prepare();
    const pending = native.translate("пример", "q", signal());
    await vi.advanceTimersByTimeAsync(800);
    expect(await pending).toBeNull();
    expect(await native.translate("другой", "q", signal())).toBeNull();
    expect(f.translate).toHaveBeenCalledTimes(1);
    complete?.("late");
    await Promise.resolve();
    await Promise.resolve();
    expect(await native.translate("другой", "q", signal())).toBe("example");
    expect(native.cached("пример", "q")).toBeNull();
    native.reset();
  });
  it("destroys an instance created after opt-out", async () => {
    const f = fake();
    let complete: ((value: NativeInstance) => void) | undefined;
    const factory = { create: () => new Promise<NativeInstance>((resolve) => { complete = resolve; }) };
    const native = new NativeAnswerTranslator(factory);
    const pending = native.prepare();
    native.reset();
    expect(await pending).toBe(false);
    complete?.({ translate: f.translate, destroy: f.destroy });
    await Promise.resolve();
    expect(f.destroy).toHaveBeenCalledTimes(1);
    expect(native.status).toBe("idle");
  });
  it("reports failed preparation without a retry loop", async () => {
    const create = vi.fn(async () => { throw Error("not supported"); });
    const native = new NativeAnswerTranslator({ create });
    expect(await native.prepare()).toBe(false);
    expect(native.status).toBe("failed");
    expect(await native.translate("пример", "q", signal())).toBeNull();
    expect(create).toHaveBeenCalledTimes(1);
  });
});
