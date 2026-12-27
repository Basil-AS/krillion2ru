import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const extensionPath = path.resolve(".output/chrome-mv3");

function parseRgb(color: string): [number, number, number] {
  const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/u);
  if (!m) return [0, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const s = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (s[0] ?? 0) + 0.7152 * (s[1] ?? 0) + 0.0722 * (s[2] ?? 0);
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(parseRgb(fg));
  const l2 = relativeLuminance(parseRgb(bg));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("options/popup WCAG 2.2 AA contrast (light & dark), keyboard navigation, 320px layout, and idle /faq route", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const extensionId = new URL(worker.url()).host;

    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 640 });

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`chrome-extension://${extensionId}/options.html`);
      await expect(page.locator("#enabled")).toBeEnabled();

      // Zero horizontal overflow at 320px narrow viewport
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);

      // WCAG AA text contrast >= 4.5:1 on body and card heading
      const colors = await page.evaluate(() => {
        const card = document.querySelector(".card") as HTMLElement;
        const heading = document.querySelector("h1") as HTMLElement;
        return {
          bodyBg: getComputedStyle(document.body).backgroundColor,
          headingFg: getComputedStyle(heading).color,
          cardBg: getComputedStyle(card).backgroundColor,
          cardFg: getComputedStyle(card).color,
        };
      });
      expect(contrastRatio(colors.headingFg, colors.bodyBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.cardFg, colors.cardBg)).toBeGreaterThanOrEqual(4.5);
    }

    // Keyboard Tab reaches primary toggle
    await page.keyboard.press("Tab");
    const focusedId = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(focusedId).toBe("enabled");

    // Idle unsupported route (/faq) has zero injected game/review/party controls
    await context.route("https://krillion.io/faq", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><html><body><main><h1>FAQ</h1><p>Static help text.</p></main></body></html>",
      }),
    );
    await page.goto("https://krillion.io/faq");
    await expect(page.locator("[data-kr2-daily], [data-kr2-review]")).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("provider credentials appear inline only when relevant in popup and options", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`chrome-extension://${extensionId}/popup.html`);
    const select = page.locator("#provider-select");
    const fields = page.locator("#provider-key-fields");
    const deepL = page.locator("#deepl-api-key");
    const yandex = page.locator("#yandex-api-key");
    const save = page.locator("#save-provider-keys");
    const edit = page.locator("#edit-provider-keys");
    await expect(select).toBeEnabled();
    await expect(fields).toBeHidden();
    await select.selectOption("deepl");
    await expect(deepL).toBeVisible();
    await expect(deepL).toHaveAttribute("type", "password");
    await expect(yandex).toBeHidden();
    await save.click();
    await expect(page.locator("#provider-key-status")).toContainText("Введите API-ключ DeepL");
    await deepL.fill("unsaved-test-placeholder:fx");
    await select.selectOption("google");
    await expect(fields).toBeHidden();
    await expect(edit).toBeHidden();
    await select.selectOption("deepl");
    await expect(deepL).toHaveValue("");
    await select.selectOption("yandex");
    await expect(yandex).toBeVisible();
    await expect(page.locator("#yandex-folder-id")).toBeVisible();
    await expect(deepL).toBeHidden();
    await select.selectOption("libretranslate");
    await expect(page.locator("#libre-url")).toBeVisible();
    await expect(page.locator("#libre-api-key")).toBeVisible();
    await expect(yandex).toBeHidden();
    await page.locator("#libre-url").fill("http://example.invalid/translate");
    await save.click();
    await expect(page.locator("#provider-key-status")).toContainText("HTTPS URL");
    expect(await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )).toBe(false);

    // Seed synthetic stored credentials without granting permissions or contacting providers.
    await page.evaluate(async () => {
      const storage = (globalThis as unknown as {
        chrome: { storage: { local: {
          get: (key: string) => Promise<Record<string, Record<string, unknown>>>;
          set: (value: Record<string, unknown>) => Promise<void>;
        } } };
      }).chrome.storage.local;
      const key = "krillion2ru.settings.v1";
      const stored = await storage.get(key);
      await storage.set({ [key]: {
        ...stored[key],
        provider: "deepl",
        deeplApiKey: "synthetic-deepl:fx",
        yandexApiKey: "synthetic-yandex",
      } });
    });
    await expect(select).toHaveValue("deepl");
    await expect(fields).toBeHidden();
    await expect(edit).toContainText("Ключ сохранён");
    await edit.click();
    await expect(deepL).toHaveValue("synthetic-deepl:fx");
    await deepL.fill("");
    // Clearing an existing key requires no new network permission.
    await save.click();
    await expect(deepL).toBeVisible();
    await expect(deepL).toHaveValue("");
    await expect(select).toBeEnabled();
    await page.reload();
    await expect(select).toHaveValue("deepl");
    await expect(deepL).toHaveValue("");
    await select.selectOption("yandex");
    await expect(edit).toContainText("Ключ сохранён");
    await edit.click();
    await expect(yandex).toHaveValue("synthetic-yandex");

    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await expect(select).toBeEnabled();
    await select.selectOption("auto");
    await expect(fields).toBeHidden();
    await edit.click();
    await expect(yandex).toBeVisible();
    await expect(deepL).toBeVisible();
    await expect(page.locator("#libre-url")).toBeVisible();
    await edit.click();
    await expect(fields).toBeHidden();
    await select.selectOption("deepl");
    await expect(deepL).toBeVisible();
    await expect(yandex).toBeHidden();
  } finally {
    await context.close();
  }
});
