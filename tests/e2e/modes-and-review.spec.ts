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
    await expect(page.locator(".pf-chat-list p").first()).toHaveText("Waiting for host");
    await expect(page.locator(".pf-timer")).toHaveText("00:42");
    await expect(page.locator("#room-settings h2")).toHaveText("Настройки комнаты");
    await expect(page.locator("#room-settings")).toContainText("Мин. время хода");
    await expect(page.locator("#lives-value")).toHaveText("3");
    await expect(page.locator("#turn-value")).toHaveText("10S");
    await expect(page.locator("#points-value")).toHaveText("600");
    await expect(page.locator("#room-visibility")).toHaveText("Приватная");
    await expect(page.locator("#wake")).toHaveText("РАЗБУДИТЬ ФУГУ ▼");
    await expect(page.locator(".pf-room .c")).toHaveText("DEMO");
    await expect(page.locator("#chat-panel h2")).toHaveText("Чат");
    await expect(page.locator("#chat-draft")).toHaveAttribute("placeholder", "Напишите сообщение…");
    await expect(page.locator("#chat-draft")).toHaveValue("Sample draft");
    await expect(page.locator("#chat-send")).toHaveText("Отправить");
    await expect(page.locator("#chat-send")).toHaveAttribute("aria-label", "Отправить");
    await expect(page.locator("#chat-panel .pf-chat-list")).toContainText("Send");
    await expect(page.locator("#chat-panel .pf-chat-list")).toContainText("PlayerExample joined");
    await page.locator("#chat-toggle").click();
    await expect(page.locator("#chat-toggle")).toHaveText("Включить чат");
    await expect(page.locator("#chat-toggle")).toHaveAttribute("aria-label", "Включить чат");
    await worker.evaluate(async () => {
      await (globalThis as WorkerScope).chrome.storage.local.set({ "krillion2ru.settings.v1": {
        schemaVersion: 1, enabled: true, experimentalDaily: true, partyEnabled: false, reviewEnabled: true,
      } });
    });
    await expect(page.locator("#room-settings h2")).toHaveText("ROOM SETTINGS");
    await expect(page.locator("#chat-toggle")).toHaveText("Turn chat on");
    await expect(page.locator("#chat-toggle")).toHaveAttribute("aria-label", "Turn chat on");
    await expect(page.locator("#chat-draft")).toHaveAttribute("placeholder", "say something…");
    await expect(page.locator("#chat-draft")).toHaveValue("Sample draft");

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
