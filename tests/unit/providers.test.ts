import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "../../src/core/settings";
import { translateQuestion } from "../../src/i18n/questions";
import { createMemoryBackend, putCachedTranslation } from "../../src/storage/idb";
import {
  OnlineTranslationBroker,
  preservesNumericTokens,
  protectLatinPatterns,
  restoreLatinPatterns,
  translateWithDeepL,
  translateWithGoogle,
  translateWithLibreTranslate,
  translateWithMyMemory,
  translateWithYandex,
} from "../../src/translation/providers";

const signal = () => new AbortController().signal;

describe("multi-provider translation adapters (Google, Yandex, DeepL, MyMemory, LibreTranslate)", () => {
  it("parses Google Translate segments accurately", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify([[["Назовите ", "Name "], ["рождественский фильм", "a Christmas film"]]]), {
        status: 200,
      })) as typeof fetch;
    expect(await translateWithGoogle("Name a Christmas film", "en", "ru", signal(), fetchImpl)).toBe(
      "Назовите рождественский фильм",
    );
  });

  it("parses Yandex Cloud Translate v2 response with Api-Key header", async () => {
    let authHeader = "";
    const fetchImpl = (async (_url: string | URL | Request, init?: RequestInit) => {
      authHeader = (init?.headers as Record<string, string>)?.Authorization ?? "";
      return new Response(JSON.stringify({ translations: [{ text: "Home Alone" }] }), { status: 200 });
    }) as typeof fetch;
    const out = await translateWithYandex("Один дома", "ru", "en", "secret-key", "folder-1", signal(), fetchImpl);
    expect(out).toBe("Home Alone");
    expect(authHeader).toBe("Api-Key secret-key");
  });

  it("routes DeepL :fx keys to api-free.deepl.com and Pro keys to api.deepl.com", async () => {
    const seenUrls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      seenUrls.push(String(url));
      return new Response(JSON.stringify({ translations: [{ text: "Christmas tree" }] }), { status: 200 });
    }) as typeof fetch;
    expect(await translateWithDeepL("ёлка", "ru", "en", "abc:fx", signal(), fetchImpl)).toBe("Christmas tree");
    expect(await translateWithDeepL("ёлка", "ru", "en", "pro-key", signal(), fetchImpl)).toBe("Christmas tree");
    expect(seenUrls).toEqual([
      "https://api-free.deepl.com/v2/translate",
      "https://api.deepl.com/v2/translate",
    ]);
  });

  it("parses MyMemory and LibreTranslate responses and rejects insecure remote HTTP", async () => {
    const mmFetch = (async () =>
      new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: "Borscht" } }), {
        status: 200,
      })) as typeof fetch;
    expect(await translateWithMyMemory("борщ", "ru", "en", signal(), mmFetch)).toBe("Borscht");

    const libreFetch = (async () =>
      new Response(JSON.stringify({ translatedText: "Noodle soup" }), { status: 200 })) as typeof fetch;
    expect(
      await translateWithLibreTranslate("суп с лапшой", "ru", "en", "http://localhost:5000/translate", "", signal(), libreFetch),
    ).toBe("Noodle soup");
    expect(
      await translateWithLibreTranslate("суп", "ru", "en", "http://evil.example/translate", "", signal(), libreFetch),
    ).toBeNull();
  });

  it("fails over automatically from rate-limited Google (429) to MyMemory and caches in L2 IDB", async () => {
    const backend = createMemoryBackend();
    let calls = 0;
    const fetchImpl = (async (url: string | URL | Request) => {
      calls += 1;
      const target = String(url);
      if (target.includes("translate.googleapis.com")) {
        return new Response("Too Many Requests", { status: 429 });
      }
      return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: "Kraken" } }), {
        status: 200,
      });
    }) as typeof fetch;

    const settings: Settings = { ...DEFAULT_SETTINGS, provider: "auto", autoTranslateOnline: true };
    const broker = new OnlineTranslationBroker(async () => settings, fetchImpl, backend);

    const first = await broker.translate(
      { text: "кракен", sourceLang: "ru", targetLang: "en", contextCategory: "general" },
      signal(),
    );
    expect(first).toEqual({ text: "Kraken", provider: "mymemory", cached: false });
    expect(calls).toBe(2);

    // Second request served from L2 cache with zero network calls
    const second = await broker.translate(
      { text: "кракен", sourceLang: "ru", targetLang: "en", contextCategory: "general" },
      signal(),
    );
    expect(second).toEqual({ text: "Kraken", provider: "mymemory", cached: true });
    expect(calls).toBe(2);
  });

  it("rejects numeric interpretations, bypasses old cache entries and fails over to a valid translation", async () => {
    const backend = createMemoryBackend();
    const source = "Name a verb starting with “wr”";
    await putCachedTranslation({
      sourceLang: "en", targetLang: "ru", textNorm: source.toLowerCase(),
      contextCategory: "general", providerId: "google",
    }, "Назовите глагол, начинающийся с цифры «wr»", { backend });
    const calls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      const parsed = new URL(String(url));
      const q = parsed.searchParams.get("q") ?? "";
      expect(q).toBe("Name a verb starting with [KRLATINA]");
      calls.push(parsed.hostname);
      if (parsed.hostname === "translate.googleapis.com") {
        return new Response(JSON.stringify([[["Назовите глагол, начинающийся с цифры [KRLATINA]", q]]]));
      }
      return new Response(JSON.stringify({
        responseStatus: 200, responseData: { translatedText: "Назовите глагол, начинающийся на [KRLATINA]" },
      }));
    }) as typeof fetch;
    const broker = new OnlineTranslationBroker(
      async () => ({ ...DEFAULT_SETTINGS, provider: "google" }), fetchImpl, backend,
    );
    const res = await broker.translate({ text: source, sourceLang: "en", targetLang: "ru" }, signal());
    expect(res).toEqual({ text: "Назовите глагол, начинающийся на «wr»", provider: "mymemory", cached: false });
    expect(calls).toEqual(["translate.googleapis.com", "api.mymemory.translated.net"]);
    const cached = await broker.translate({ text: source, sourceLang: "en", targetLang: "ru" }, signal());
    expect(cached).toEqual({ ...res, cached: true });
    expect(calls).toHaveLength(2);
  });

  it("preserves Latin letters and suffixes (-ing, Q, Z) in local templates and EN->RU online translation", async () => {
    expect(translateQuestion("Name a word ending in -ing")?.text).toBe(
      "Назовите английское слово, оканчивающееся на «-ing»",
    );
    expect(translateQuestion("Name a word starting with Q")?.text).toBe(
      "Назовите английское слово, начинающееся на «Q»",
    );
    expect(translateQuestion("Name a word without the letter E")?.text).toBe(
      "Назовите английское слово без буквы «E»",
    );

    const p1 = protectLatinPatterns("Name a verb ending in -ing");
    expect(p1.tokens).toEqual(["-ing"]);
    expect(restoreLatinPatterns(`Назовите глагол, оканчивающийся на ${p1.masked.match(/\[KRLATINA\]/)?.[0]}`, p1.tokens)).toBe(
      "Назовите глагол, оканчивающийся на «-ing»",
    );

    const backend = createMemoryBackend();
    const fetchImpl = (async (url: string | URL | Request) => {
      const q = new URL(String(url)).searchParams.get("q") ?? "";
      expect(q).toContain("[KRLATINA]");
      expect(q).not.toContain("-ing");
      return new Response(
        JSON.stringify([[["Назовите глагол, оканчивающийся на [KRLATINA]", q]]]),
        { status: 200 },
      );
    }) as typeof fetch;

    const broker = new OnlineTranslationBroker(
      async () => ({ ...DEFAULT_SETTINGS, provider: "google", autoTranslateOnline: true }),
      fetchImpl,
      backend,
    );
    const res = await broker.translate(
      { text: "Name a verb ending in -ing", sourceLang: "en", targetLang: "ru", contextCategory: "general" },
      signal(),
    );
    expect(res.text).toBe("Назовите глагол, оканчивающийся на «-ing»");

    // Regression: curly quotes “snow” must be protected, while prepositions "at"/"from" and article "a" must NEVER be masked.
    const snow = protectLatinPatterns("Name a country whose name contains at least 2 letters from the word “snow”.");
    expect(snow.tokens).toEqual(["snow"]);
    expect(snow.masked).toBe("Name a country whose name contains at least 2 letters from the word [KRLATINA].");
    expect(
      restoreLatinPatterns("Назовите страну, в названии которой содержится не менее 2 букв из слова [KRLATINA].", snow.tokens),
    ).toBe("Назовите страну, в названии которой содержится не менее 2 букв из слова «snow».");

    const vowel = protectLatinPatterns("Name a word starting with a vowel");
    expect(vowel.tokens).toEqual([]);
    expect(vowel.masked).toBe("Name a word starting with a vowel");

    const letterQ = protectLatinPatterns("Name a country starting with Q");
    expect(letterQ.tokens).toEqual(["Q"]);
    expect(protectLatinPatterns("Name a word containing the letter a").tokens).toEqual(["a"]);
    const quotedSuffix = protectLatinPatterns("Name a verb ending in “-ing”");
    expect(quotedSuffix).toEqual({ masked: "Name a verb ending in [KRLATINA]", tokens: ["-ing"] });
    expect(restoreLatinPatterns("Назовите слово, начинающееся с цифры [KRLATINA]", ["wr"])).toBeNull();
    expect(restoreLatinPatterns("Назовите слово", ["wr"])).toBeNull();
    expect(restoreLatinPatterns("Назовите слово [KRLATINA] [KRLATINA]", ["wr"])).toBeNull();
    expect(restoreLatinPatterns("Назовите слово на [krlatina]", ["wr"])).toBe("Назовите слово на «wr»");
  });
});

describe("explicit provider comparison and context", () => {
  it("never falls back to an unselected provider and passes context only to DeepL with consent", async () => {
    const seen: Array<{ host: string; body: Record<string, unknown> }> = [];
    let settings: Settings = { ...DEFAULT_SETTINGS, providerStrategy:"compare", compareProviders:["google","deepl"], deeplApiKey:"test:fx" };
    const broker = new OnlineTranslationBroker(async () => settings, (async (url, init) => {
      const host = new URL(String(url)).hostname;
      seen.push({host,body:init?.body ? JSON.parse(String(init.body)) : {}});
      return host.includes("deepl") ? Response.json({translations:[{text:"Cat"}]}) : new Response("",{status:429});
    }) as typeof fetch, createMemoryBackend());
    const req = {text:"кот",sourceLang:"ru",targetLang:"en",questionContext:"Synthetic category"};
    expect((await broker.translate({...req,compareProvider:"yandex"},signal())).text).toBeNull();
    expect((await broker.translate({...req,compareProvider:"google"},signal())).text).toBeNull();
    expect(seen).toHaveLength(1);
    expect((await broker.translate({...req,compareProvider:"deepl"},signal())).text).toBe("Cat");
    expect(seen[1]?.body.context).toBeUndefined();
    settings = {...settings,shareQuestionContext:true};
    expect((await broker.translate({...req,compareProvider:"deepl"},signal())).text).toBe("Cat");
    expect(seen[2]?.body.context).toBe("Synthetic category");
    expect((await broker.translate({...req,compareProvider:"deepl"},signal())).cached).toBe(false);
    settings = {...settings,autoTranslateOnline:false};
    expect((await broker.translate({...req,compareProvider:"deepl"},signal())).text).toBeNull();
  });
});

describe("runtime provider recovery", () => {
  const request = (text: string, budgetMs = 250) => ({
    text, sourceLang: "ru", targetLang: "en", budgetMs,
  });
  const google = () => Response.json([[["recovered", "пример"]]]);
  const reserve = () => Response.json({ responseStatus: 200, responseData: { translatedText: "fallback" } });

  it("uses the reserve in the same request, skips the stalled provider and recovers after cooldown", async () => {
    let now = Date.now();
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    const calls: string[] = [];
    let release: ((response: Response) => void) | undefined;
    let recovered = false;
    let primarySignal: AbortSignal | undefined;
    const fetchImpl = (async (input, init) => {
      const host = new URL(String(input)).hostname;
      calls.push(host);
      if (host === "translate.googleapis.com") {
        primarySignal = init?.signal ?? undefined;
        return recovered ? google() : new Promise<Response>((resolve) => { release = resolve; });
      }
      return reserve();
    }) as typeof fetch;
    const settings: Settings = { ...DEFAULT_SETTINGS, provider: "google", autoTranslateOnline: true };
    const broker = new OnlineTranslationBroker(async () => settings, fetchImpl, createMemoryBackend());
    try {
      expect(await broker.translate(request("пример один"), signal())).toMatchObject({ provider: "mymemory", text: "fallback" });
      expect(primarySignal?.aborted).toBe(true);
      expect(broker.status(settings)).toMatchObject({
        preferred: "google", next: "mymemory", active: "mymemory",
        failures: [{ provider: "google", reason: "timeout", retryInMs: 15_000 }],
      });
      expect(await broker.translate(request("пример два"), signal())).toMatchObject({ provider: "mymemory" });
      expect(calls).toEqual(["translate.googleapis.com", "api.mymemory.translated.net", "api.mymemory.translated.net"]);
      // A late response cannot overwrite the accepted reserve or erase its cooldown.
      release?.(google());
      await Promise.resolve();
      expect(broker.status(settings).next).toBe("mymemory");
      now += 15_001;
      recovered = true;
      expect(await broker.translate(request("пример три"), signal())).toMatchObject({ provider: "google", text: "recovered" });
      expect(broker.status(settings)).toMatchObject({ preferred: "google", next: "google", active: "google", failures: [] });
      expect(settings.provider).toBe("google");
    } finally { clock.mockRestore(); release?.(google()); }
  });

  it.each([[429, "rate-limit", 120_000], [401, "credentials", 300_000], [456, "quota", 300_000]] as const)(
    "quarantines HTTP %s, honors Retry-After and allows explicit settings reset",
    async (status, reason, retryInMs) => {
      const clock = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
      const calls: string[] = [];
      const settings: Settings = { ...DEFAULT_SETTINGS, provider: "deepl", deeplApiKey: "test-key:fx" };
      const fetchImpl = (async (input) => {
        const host = new URL(String(input)).hostname;
        calls.push(host);
        return host.includes("deepl.com")
          ? new Response("", { status, headers: { "Retry-After": "120" } }) : google();
      }) as typeof fetch;
      const broker = new OnlineTranslationBroker(async () => settings, fetchImpl, createMemoryBackend());
      try {
        expect(await broker.translate(request("первый пример"), signal())).toMatchObject({ provider: "google" });
        expect(broker.status(settings).failures).toEqual([{ provider: "deepl", reason, retryInMs }]);
        await broker.translate(request("другой пример"), signal());
        expect(calls.filter((host) => host.includes("deepl.com"))).toHaveLength(1);
        broker.resetHealth();
        expect(broker.status(settings)).toMatchObject({ next: "deepl", failures: [] });
      } finally { clock.mockRestore(); }
    },
  );

  it("treats cancellation as cancellation, without quarantining or calling a reserve", async () => {
    const controller = new AbortController();
    const called = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      controller.abort();
      expect(init?.signal?.aborted).toBe(true);
      return google();
    });
    const settings: Settings = { ...DEFAULT_SETTINGS, provider: "google" };
    const broker = new OnlineTranslationBroker(async () => settings, called as typeof fetch, createMemoryBackend());
    expect(await broker.translate(request("отмена"), controller.signal)).toMatchObject({ text: null });
    expect(called).toHaveBeenCalledTimes(1);
    expect(broker.status(settings).failures).toEqual([]);
  });

  it("does not send an unselected provider a comparison request when the selected service fails", async () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, providerStrategy: "compare", compareProviders: ["google", "mymemory"] };
    const fetchImpl = vi.fn(async () => new Response("", { status: 503 }));
    const broker = new OnlineTranslationBroker(async () => settings, fetchImpl as typeof fetch, createMemoryBackend());
    expect(await broker.translate({ ...request("пример"), compareProvider: "google" }, signal())).toMatchObject({ text: null });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(await broker.translate({ ...request("другой пример"), compareProvider: "google" }, signal())).toMatchObject({ text: null });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("preserves numeric tokens across English comma and Russian space thousands separators", () => {
    expect(
      preservesNumericTokens(
        "Name a city or town that starts with S (10,000+ residents)",
        "Назовите город или посёлок на букву «S» (10 000+ жителей)",
      ),
    ).toBe(true);
    expect(
      preservesNumericTokens(
        "Population 1,000,000+ and 3.5 km",
        "Население 1\u00a0000\u00a0000+ и 3,5 км",
      ),
    ).toBe(true);
    expect(
      preservesNumericTokens(
        "Name a city (10,000+ residents)",
        "Назовите город (20 000+ жителей)",
      ),
    ).toBe(false);
  });

  it("allows per-provider fan-out requests when provider is set to auto", async () => {
    const settings: Settings = { ...DEFAULT_SETTINGS, provider: "auto", providerStrategy: "fallback" };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("translate.googleapis.com")) {
        return new Response(JSON.stringify([[["historical comedy", "историческая комедия"]]]));
      }
      if (url.includes("mymemory.translated.net")) {
        return new Response(JSON.stringify({ responseStatus: 200, responseData: { translatedText: "historic comedy" } }));
      }
      return new Response("", { status: 404 });
    });
    const broker = new OnlineTranslationBroker(async () => settings, fetchImpl as typeof fetch, createMemoryBackend());
    const [g, m] = await Promise.all([
      broker.translate({ ...request("историческая комедия"), compareProvider: "google" }, signal()),
      broker.translate({ ...request("историческая комедия"), compareProvider: "mymemory" }, signal()),
    ]);
    expect(g).toMatchObject({ text: "historical comedy", provider: "google" });
    expect(m).toMatchObject({ text: "historic comedy", provider: "mymemory" });
  });
});
