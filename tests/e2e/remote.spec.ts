import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const fixture = readFileSync("tests/fixtures/daily.html", "utf8");
const extensionPath = path.resolve(".output/chrome-mv3");
const origin = "https://api.mymemory.translated.net/*";

type TestScope = typeof globalThis & {
  chrome: { storage: { local: { set(values: Record<string, unknown>): Promise<void> } } };
  fixtureCalls: number;
};

// A disposable package copy pre-grants the same single host permission to
// emulate a user's approval without automating privileged browser dialogs.
// The original production manifest is separately verified by CI. No live
// provider is contacted even if the worker test mock is lost.
test("remote fallback requires consent and trusted input, caches and revokes safely", async () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), "kr2-remote-fixture-"));
  let context: Awaited<ReturnType<typeof chromium.launchPersistentContext>> | undefined;
  try {
    cpSync(extensionPath, temp, { recursive: true });
    const manifestPath = path.join(temp, "manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    manifest.host_permissions = [...(manifest.host_permissions ?? []), origin];
    manifest.optional_host_permissions = (manifest.optional_host_permissions ?? [])
      .filter((host: string) => host !== origin);
    writeFileSync(manifestPath, JSON.stringify(manifest));

    context = await chromium.launchPersistentContext("", {
      channel: "chromium", headless: true,
      args: [
        `--disable-extensions-except=${temp}`,
        `--load-extension=${temp}`,
        "--host-resolver-rules=MAP api.mymemory.translated.net ~NOTFOUND",
      ],
    });
    await context.route("https://krillion.io/**", (route) =>
      route.fulfill({ contentType: "text/html", body: fixture }));
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    await worker.evaluate(() => {
      const scope = globalThis as TestScope;
      scope.fixtureCalls = 0;
      scope.fetch = async (input) => {
        const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
        if (url.origin !== "https://api.mymemory.translated.net" ||
            url.pathname !== "/get" || url.searchParams.get("langpair") !== "ru|en" ||
            url.searchParams.get("q") !== "пример перевода") {
          throw Error("Unexpected fixture request");
        }
        scope.fixtureCalls += 1;
        return Response.json({
          responseStatus: 200, responseDetails: "", quotaFinished: false,
          responseData: { translatedText: "sample translation" },
        });
      };
    });
    const setConsent = (enabled: boolean) => worker.evaluate(async (value) => {
      await (globalThis as TestScope).chrome.storage.local.set({
        "krillion2ru.settings.v1": { schemaVersion: 1, enabled: true, experimentalDaily: true, autoTranslateOnline: false, remoteMyMemory: value },
      });
    }, enabled);
    const calls = () => worker.evaluate(() => (globalThis as TestScope).fixtureCalls);

    await setConsent(false);
    const page = await context.newPage();
    await page.goto("https://krillion.io/");
    await page.bringToFront();
    const input = page.locator(".ds-input");
    const panel = page.locator("[data-kr2-daily]");
    await expect(page.locator(".prompt")).toContainText("Назовите фильм");
    await input.fill("пример перевода");
    await expect(panel.getByRole("status")).toContainText("Локальное соответствие не найдено");
    expect(await calls()).toBe(0);

    await input.fill("");
    await setConsent(true);
    // A site may change its own input, but this must not authorize transfer.
    await input.evaluate((element: HTMLInputElement) => {
      element.value = "пример перевода";
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await expect(panel.getByRole("status")).toContainText("Локальное соответствие не найдено");
    expect(await calls()).toBe(0);

    await input.fill("");
    await input.fill("пример перевода");
    const result = panel.getByRole("button", { name: "MyMemory: sample translation", exact: true });
    await expect(result).toBeVisible();
    await expect(input).toHaveValue("пример перевода");
    expect(await calls()).toBe(1);
    await result.click();
    await expect(input).toHaveValue("sample translation");
    await expect(page.locator(".ds-dive-btn")).not.toHaveAttribute("data-count", /.+/);

    await input.fill("пример перевода");
    await expect(result).toBeVisible();
    expect(await calls()).toBe(1);

    await setConsent(false);
    await expect(result).toHaveCount(0);
    await expect(panel.getByRole("status")).toContainText("Локальное соответствие не найдено");
    await expect(input).toHaveValue("пример перевода");
    await expect(page.locator("#clock")).toHaveText("20");
    expect(await calls()).toBe(1);
  } finally {
    await context?.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
