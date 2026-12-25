import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const fixture = readFileSync("tests/fixtures/daily.html", "utf8");
const extensionPath = path.resolve(".output/chrome-mv3");

test("opt-in exact native handoff preserves one trusted action on a narrow touch viewport", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    await context.route("https://krillion.io/**", (route) =>
      route.fulfill({ contentType: "text/html", body: fixture }));
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const options = await context.newPage();
    await options.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
    const daily = options.getByRole("checkbox", { name: "Экспериментальный перевод Daily Dive" });
    const handoff = options.getByRole("checkbox", { name: "Подставлять точное словарное название при нажатии Dive" });
    await expect(daily).toBeChecked();
    await expect(handoff).toBeChecked();
    await handoff.uncheck();
    const page = await context.newPage();
    await page.goto("https://krillion.io/");
    await page.bringToFront();
    const input = page.locator(".ds-input");
    const submit = page.locator(".ds-dive-btn");
    const preview = page.getByRole("button", { name: "Использовать: Brave" });
    await input.fill("Храбрая сердцем");
    await expect(preview).toBeVisible();
    const rect = await preview.boundingBox();
    expect(rect?.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Храбрая сердцем");
    await expect(submit).toHaveAttribute("data-count", "1");

    await options.bringToFront();
    await handoff.check();
    await page.bringToFront();
    await input.fill("");
    await input.fill("Храбрая сердцем");
    await expect(preview).toBeVisible();
    await submit.evaluate((button: HTMLButtonElement) => button.click());
    await expect(submit).toHaveAttribute("data-answer", "Храбрая сердцем");
    await expect(submit).toHaveAttribute("data-count", "2");
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Brave");
    await expect(submit).toHaveAttribute("data-count", "3");
    await expect(input).toHaveValue("Brave");

    await input.fill("Крепкий орешек");
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Крепкий орешек");
    await input.fill("Храбрая сердцем");
    await page.locator(".prompt").evaluate((el) => { el.textContent = "Name a country"; });
    await expect(page.locator(".prompt")).toHaveText("Назовите страну");
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Храбрая сердцем");
    await input.evaluate((el: HTMLInputElement) => {
      el.value = "Франция";
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Франция");
    await input.fill("Германия");
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Germany");
    await expect(submit).toHaveAttribute("data-count", "7");
    await expect(page.locator("#clock")).toHaveText("20");
    await options.bringToFront();
    await handoff.uncheck();
    await page.bringToFront();
    await input.fill("Франция");
    await submit.tap();
    await expect(submit).toHaveAttribute("data-answer", "Франция");
    await expect(submit).toHaveAttribute("data-count", "8");
  } finally {
    await context.close();
  }
});
