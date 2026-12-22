import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const fixtures = {
  "/unlimited/classic": readFileSync("tests/fixtures/unlimited.html", "utf8"),
  "/archive": readFileSync("tests/fixtures/archive.html", "utf8"),
  "/packs": readFileSync("tests/fixtures/packs.html", "utf8"),
  "/party": readFileSync("tests/fixtures/party.html", "utf8"),
  "/review": readFileSync("tests/fixtures/review.html", "utf8"),
};
const extensionPath = path.resolve(".output/chrome-mv3");

type WorkerScope = typeof globalThis & {
  chrome: { storage: { local: { set(values: Record<string, unknown>): Promise<void> } } };
};

test("multi-mode localization (Unlimited, Archive, Packs), read-only Puffer Party, and completed-round review", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    await context.route("https://krillion.io/**", (route) => {
      const url = new URL(route.request().url());
      const body = fixtures[url.pathname as keyof typeof fixtures] ?? fixtures["/unlimited/classic"];
      return route.fulfill({ contentType: "text/html", body });
    });

    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    await worker.evaluate(async (settings) => {
      await (globalThis as WorkerScope).chrome.storage.local.set({ "krillion2ru.settings.v1": settings });
    }, {
      schemaVersion: 1,
      enabled: true,
      experimentalDaily: true,
      partyEnabled: true,
      reviewEnabled: true,
    });

    const page = await context.newPage();

    // Unlimited route localizes prompt and translates Russian answer
    await page.goto("https://krillion.io/unlimited/classic");
    await expect(page.locator(".prompt")).toHaveText("Назовите мультфильм Pixar");
    await page.locator(".ds-input").fill("Храбрая сердцем");
    await expect(page.locator("[data-kr2-daily]")).toContainText("Использовать: Brave");

    // Archive and Packs routes activate DailyLocalizer cleanly
    await page.goto("https://krillion.io/archive");
    await expect(page.locator(".prompt")).toHaveText("Назовите классический роман");

    await page.goto("https://krillion.io/packs");
    await expect(page.locator(".prompt")).toHaveText("Назовите фильм ужасов");

    // Puffer Party localizes lobby/HUD/round/prompt while preserving player names, chat, and timer
    await page.goto("https://krillion.io/party");
    await expect(page.locator(".pf-root h1")).toHaveText("Вечеринка Puffer");
    await expect(page.locator(".pf-status")).toHaveText("Ожидание ведущего");
    await expect(page.locator(".pf-round")).toHaveText("Раунд 2 из 5");
    await expect(page.locator(".pf-root .prompt")).toHaveText("Назовите мультфильм Pixar");
    await expect(page.locator(".pf-name").first()).toHaveText("Host");
    await expect(page.locator(".pf-chat-list p")).toHaveText("Waiting for host");
    await expect(page.locator(".pf-timer")).toHaveText("00:42");

    // Completed review annotates revealed answers and mounts explicit export buttons
    await page.goto("https://krillion.io/review");
    await expect(page.locator(".ds-reveal-item").first()).toContainText("Brave");
    await expect(page.locator(".ds-reveal-item").first()).toContainText("Храбрая сердцем");
    await expect(page.locator("[data-kr2-export=json]")).toBeVisible();
    await expect(page.locator("[data-kr2-export=csv]")).toBeVisible();
  } finally {
    await context.close();
  }
});
