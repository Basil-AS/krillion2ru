import { describe, expect, it } from "vitest";
import { createMemoryBackend } from "../../src/storage/idb";
import { BergamotBroker } from "../../src/translation/bergamot-broker";
import type { BergamotEngine } from "../../src/translation/bergamot-engine";

describe("BergamotBroker with L2 cache and guards", () => {
  it("translates RU->EN once, serves subsequent call from L2 cache, and respects opt-out", async () => {
    const backend = createMemoryBackend();
    let calls = 0;
    const engine: BergamotEngine = {
      async translate(pair, text) {
        calls += 1;
        if (pair === "ru-en" && text === "яблоко") return "Apple";
        return null;
      },
      async unload() {},
    };

    let allowed = true;
    const broker = new BergamotBroker(async () => allowed, engine, backend);
    const signal = new AbortController().signal;

    const first = await broker.translate({ pair: "ru-en", text: "яблоко", contextCategory: "general" }, signal);
    expect(first).toEqual({ text: "Apple", cached: false });
    expect(calls).toBe(1);

    const second = await broker.translate({ pair: "ru-en", text: "яблоко", contextCategory: "general" }, signal);
    expect(second).toEqual({ text: "Apple", cached: true });
    expect(calls).toBe(1);

    allowed = false;
    const denied = await broker.translate({ pair: "ru-en", text: "яблоко", contextCategory: "general" }, signal);
    expect(denied).toEqual({ text: null, cached: false });
  });

  it("rejects EN->RU translations that alter numeric constraints", async () => {
    const backend = createMemoryBackend();
    const engine: BergamotEngine = {
      async translate(_pair, text) {
        if (text.includes("1999")) return "Назовите фильм 2000 года";
        return "Назовите фильм 1995 года";
      },
      async unload() {},
    };
    const broker = new BergamotBroker(async () => true, engine, backend);
    const signal = new AbortController().signal;

    const bad = await broker.translate({ pair: "en-ru", text: "Name a 1999 movie" }, signal);
    expect(bad).toEqual({ text: null, cached: false });

    const good = await broker.translate({ pair: "en-ru", text: "Name a 1995 movie" }, signal);
    expect(good).toEqual({ text: "Назовите фильм 1995 года", cached: false });
  });
});
