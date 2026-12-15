import { describe, expect, it, vi } from "vitest";
import { isDailySender, MyMemoryBroker } from "../../src/translation/remote-broker";

const signal = () => new AbortController().signal;

describe("remote broker authorization and cancellation", () => {
  it("accepts only this extension's top-frame Daily origin", () => {
    const sender = { id: "fixture-extension", frameId: 0, url: "https://krillion.io/?fixture=1" };
    expect(isDailySender(sender, "fixture-extension")).toBe(true);
    for (const invalid of [undefined, { ...sender, id: "other" },
      { ...sender, frameId: 1 }, { ...sender, url: "https://krillion.io/party" },
      { ...sender, url: "https://krillion.io.example.com/" },
      { ...sender, url: "https://krillion.io@evil.example/" },
      { ...sender, url: "http://krillion.io/" }, { ...sender, url: "invalid" }]) {
      expect(isDailySender(invalid, "fixture-extension")).toBe(false);
    }
  });
  it("does not fetch without fresh authorization", async () => {
    const authorized = vi.fn(async () => false);
    const translate = vi.fn(async () => "example");
    const broker = new MyMemoryBroker(authorized, translate);
    expect(await broker.request("пример", signal())).toBeNull();
    expect(translate).not.toHaveBeenCalled();
    authorized.mockResolvedValueOnce(true);
    expect(await broker.request("пример", signal())).toBe("example");
    expect(translate).toHaveBeenCalledTimes(1);
    expect(await broker.request("другой", signal())).toBeNull();
    expect(authorized).toHaveBeenCalledTimes(3);
  });
  it("never fetches if permission is revoked during an authorization check", async () => {
    let finish: ((value: boolean) => void) | undefined;
    const authorized = () => new Promise<boolean>((resolve) => { finish = resolve; });
    const translate = vi.fn(async () => "example");
    const broker = new MyMemoryBroker(authorized, translate);
    const pending = broker.request("пример", signal());
    broker.revoke();
    finish?.(true);
    expect(await pending).toBeNull();
    expect(translate).not.toHaveBeenCalled();
  });
  it("rejects concurrent work and drops late results after opt-out", async () => {
    let finish: ((value: string) => void) | undefined;
    const translate = vi.fn((_text: string, _signal: AbortSignal) =>
      new Promise<string>((resolve) => { finish = resolve; }));
    const broker = new MyMemoryBroker(async () => true, translate);
    const pending = broker.request("пример", signal());
    await Promise.resolve();
    expect(await broker.request("другой", signal())).toBeNull();
    broker.revoke();
    expect(translate.mock.calls[0]?.[1].aborted).toBe(true);
    expect(await broker.request("третий", signal())).toBeNull();
    finish?.("late");
    expect(await pending).toBeNull();
    expect(translate).toHaveBeenCalledTimes(1);
  });
  it("does not fetch malformed or cancelled messages and handles auth failures", async () => {
    const authorized = vi.fn(async () => { throw Error("unavailable"); });
    const translate = vi.fn(async () => "example");
    const broker = new MyMemoryBroker(authorized, translate);
    const c = new AbortController();
    c.abort();
    for (const invalid of [null, {}, "english", "", "я".repeat(251)]) {
      expect(await broker.request(invalid, signal())).toBeNull();
    }
    expect(await broker.request("пример", c.signal)).toBeNull();
    expect(authorized).not.toHaveBeenCalled();
    expect(await broker.request("пример", signal())).toBeNull();
    expect(translate).not.toHaveBeenCalled();
  });
});
