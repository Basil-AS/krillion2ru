import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";
const fixture = readFileSync("tests/fixtures/daily.html", "utf8");
const extensionPath = path.resolve(".output/chrome-mv3");
type Scope = typeof globalThis & { chrome: { storage: { local: { set(values: Record<string, unknown>): Promise<void> } } }; calls: string[] };

test("answer modes, shortcuts, manual comparison and native submission", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel:"chromium",headless:true,
    args:[`--disable-extensions-except=${extensionPath}`,`--load-extension=${extensionPath}`,
      "--host-resolver-rules=MAP translate.googleapis.com ~NOTFOUND,MAP api.mymemory.translated.net ~NOTFOUND"],
  });
  try {
    await context.route("https://krillion.io/**", (route) => route.fulfill({ contentType:"text/html",body:fixture }));
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    await worker.evaluate(() => {
      const scope = globalThis as Scope;
      scope.calls = [];
      scope.fetch = async (input) => {
        const url = new URL(typeof input==="string" ? input : input instanceof URL ? input.href : input.url);
        if (!["translate.googleapis.com","api.mymemory.translated.net"].includes(url.hostname)) throw Error("Unexpected request");
        scope.calls.push(url.hostname);
        return url.hostname === "translate.googleapis.com"
          ? Response.json([[["sample translation","пример перевода"]]])
          : Response.json({responseStatus:200,responseData:{translatedText:"example translation"}});
      };
    });
    const set = (patch: Record<string, unknown>) => worker.evaluate(async (settings) => {
      await (globalThis as Scope).chrome.storage.local.set({"krillion2ru.settings.v1":settings});
    },{schemaVersion:1,enabled:true,experimentalDaily:true,exactNativeHandoff:true, ...patch});
    await set({ answerMode:"transliterate",providerStrategy:"compare",compareProviders:["google","mymemory"],selectionPolicy:"manual" });
    const page = await context.newPage();
    await page.goto("https://krillion.io/lexicon?game=1");
    await page.bringToFront();
    const input = page.locator(".ds-input");
    const panel = page.locator("[data-kr2-daily]");
    const submit = page.locator(".ds-dive-btn");
    await input.fill("Щука");
    await expect(panel.getByRole("button",{name:"Транслит: Shchuka"})).toBeVisible();
    expect(await worker.evaluate(() => (globalThis as Scope).calls)).toEqual([]);
    await input.press("Alt+Enter");
    await expect(input).toHaveValue("Shchuka");
    await expect(submit).not.toHaveAttribute("data-count",/.+/);
    await input.press("Alt+Shift+T");
    await expect(panel.locator("[data-kr2-answer-mode]")).toHaveText("Оригинал");
    await input.fill("Щука");
    await expect(panel.locator("[data-kr2-preview]")).toBeHidden();
    await input.press("Alt+Shift+T");
    await expect(panel.locator("[data-kr2-answer-mode]")).toHaveText("Авто");
    await input.fill("пример перевода");
    await expect(panel.locator("[data-kr2-candidate]")).toHaveCount(3);
    await expect(panel.locator("[data-kr2-candidate]").last()).toContainText("Транслит:");
    await expect(panel.locator("[data-kr2-preview]")).toBeHidden();
    await input.press("Alt+ArrowDown");
    await expect(panel.locator("[data-kr2-preview]")).toBeVisible();
    await expect(input).toHaveValue("пример перевода");
    await input.press("Alt+Enter");
    await expect(input).toHaveValue(/(?:sample|example) translation/);
    await expect(submit).not.toHaveAttribute("data-count",/.+/);
    const calls = await worker.evaluate(() => (globalThis as Scope).calls);
    expect(new Set(calls)).toEqual(new Set(["translate.googleapis.com","api.mymemory.translated.net"]));
  } finally { await context.close(); }
});

test("a failing online translator switches to the reserve without losing or submitting the draft", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`,
      "--host-resolver-rules=MAP translate.googleapis.com ~NOTFOUND,MAP api.mymemory.translated.net ~NOTFOUND"],
  });
  try {
    await context.route("https://krillion.io/**", (route) => route.fulfill({ contentType: "text/html", body: fixture }));
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    await worker.evaluate(async () => {
      const scope = globalThis as Scope;
      scope.calls = [];
      scope.fetch = async (input, init) => {
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        scope.calls.push(url.hostname);
        if (url.hostname === "translate.googleapis.com") {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
              scope.calls.push("google-aborted");
              reject(new DOMException("Aborted", "AbortError"));
            }, { once: true });
          });
        }
        if (url.hostname !== "api.mymemory.translated.net") throw Error("Unexpected request");
        return Response.json({ responseStatus: 200, responseData: { translatedText: "backup translation" } });
      };
      await scope.chrome.storage.local.set({ "krillion2ru.settings.v1": {
        schemaVersion: 1, enabled: true, experimentalDaily: true, exactNativeHandoff: true,
        autoTranslateOnline: true, provider: "google", answerMode: "translate", providerStrategy: "fallback",
      } });
    });
    const page = await context.newPage();
    await page.goto("https://krillion.io/lexicon?game=1");
    await page.bringToFront();
    const input = page.locator(".ds-input");
    const panel = page.locator("[data-kr2-daily]");
    const preview = panel.locator("[data-kr2-preview]");
    // The content script hydrates settings asynchronously. Wait for its trusted
    // input listeners before typing; a pre-hydration draft is intentionally ignored.
    await expect(panel.locator("[data-kr2-answer-mode]")).toHaveText("Перевод");
    await input.fill("пример перевода");
    await expect.poll(() => worker.evaluate(() => (globalThis as Scope).calls)).toEqual([
      "translate.googleapis.com", "google-aborted", "api.mymemory.translated.net",
    ]);
    await expect(preview).toBeVisible();
    await expect(preview).toHaveText("MyMemory: backup translation");
    await expect(preview).toHaveAttribute("title", "Резервный переводчик: Google → MyMemory");
    await expect(input).toHaveValue("пример перевода");
    await input.fill("пример проверки");
    await expect.poll(() => worker.evaluate(() => (globalThis as Scope).calls)).toEqual([
      "translate.googleapis.com", "google-aborted", "api.mymemory.translated.net", "api.mymemory.translated.net",
    ]);
    await expect(preview).toBeVisible();
    await expect(input).toHaveValue("пример проверки");
    expect(await worker.evaluate(() => (globalThis as Scope).calls)).toEqual([
      "translate.googleapis.com", "google-aborted", "api.mymemory.translated.net", "api.mymemory.translated.net",
    ]);
    await expect(page.locator(".ds-dive-btn")).not.toHaveAttribute("data-count", /.+/);
  } finally { await context.close(); }
});
