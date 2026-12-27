import { describe, expect, it } from "vitest";
import { runBenchmark, QUICK_SAMPLES, EXTENDED_SAMPLES } from "../../src/translation/benchmark";
import { OnlineTranslationBroker } from "../../src/translation/providers";
import { DEFAULT_SETTINGS } from "../../src/core/settings";
import { createMemoryBackend } from "../../src/storage/idb";

describe("isolated synthetic benchmark", () => {
  it("measures both directions, never falls back and bypasses warm cache", async () => {
    let calls = 0;
    const broker = new OnlineTranslationBroker(async () => ({...DEFAULT_SETTINGS,providerStrategy:"compare",compareProviders:["google"]}), (async (url) => {
      calls++;
      if (new URL(String(url)).hostname !== "translate.googleapis.com") throw Error("Unexpected provider");
      return new Response("rate limit",{status:429});
    }) as typeof fetch, createMemoryBackend());
    const results = await runBenchmark(broker,["google"],false,new AbortController().signal);
    expect(QUICK_SAMPLES).toHaveLength(6);
    expect(EXTENDED_SAMPLES).toHaveLength(24);
    expect(calls).toBe(6);
    expect(results.map((result) => [result.direction,result.attempts,result.successful,result.p50])).toEqual([["ru-en",3,0,null],["en-ru",3,0,null]]);
  });
});
