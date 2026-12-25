import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const fixture = readFileSync("tests/fixtures/daily.html", "utf8");
const extensionPath = path.resolve(".output/chrome-mv3");

test("local Daily is opt-in, preserves restrictions and never submits implicitly", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    const requests: string[] = [];
    await context.route("https://krillion.io/**", (route) => {
      requests.push(new URL(route.request().url()).pathname);
      return route.fulfill({ contentType: "text/html", body: fixture });
    });
    const page = await context.newPage();
    await page.goto("https://krillion.io/");
    const prompt = page.locator(".prompt");
    const input = page.locator(".ds-input");
    const nativeSubmit = page.locator(".ds-dive-btn");
    const panel = page.locator("[data-kr2-daily]");
    await expect(prompt).toHaveText("Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)");

    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
    const experimental = popup.getByRole("checkbox", { name: "Экспериментальный перевод Daily Dive" });
    await expect(experimental).toBeChecked();
    await experimental.uncheck();
    await expect(prompt).toHaveText("Name a movie starring a woman (2,000+ IMDb votes)");
    await expect(panel).toHaveCount(0);
    await experimental.check();
    await expect(prompt).toHaveText("Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)");
    await expect(panel.locator("span[lang=en]")).toBeVisible();
    await expect(panel.locator("span[lang=en]")).toHaveText("Name a movie starring a woman (2,000+ IMDb votes)");
    await panel.getByRole("button", { name: "Оригинал" }).click();
    await expect(panel.locator("span[lang=en]")).toBeHidden();
    await panel.getByRole("button", { name: "Оригинал" }).click();
    await expect(panel.locator("span[lang=en]")).toBeVisible();

    await input.fill("Храбрая сердцем");
    const insert = panel.getByRole("button", { name: "Использовать: Brave", exact: true });
    await expect(insert).toBeVisible();
    await expect(input).toHaveValue("Храбрая сердцем");
    await expect(nativeSubmit).not.toHaveAttribute("data-count", /.+/);
    await insert.evaluate((button: HTMLButtonElement) => button.click());
    await expect(input).toHaveValue("Храбрая сердцем");
    await insert.click();
    await expect(input).toHaveValue("Brave");
    await expect(nativeSubmit).not.toHaveAttribute("data-count", /.+/);
    await nativeSubmit.click();
    await expect(nativeSubmit).toHaveAttribute("data-count", "1");
    await expect(nativeSubmit).toHaveAttribute("data-answer", "Brave");

    await input.fill("Крепкий орешек");
    await expect(panel.getByRole("status")).toContainText("Неоднозначное");
    await expect(panel.getByRole("button", { name: /^Использовать:/ })).toHaveCount(0);
    await input.fill("Храбрая сердцем");
    await expect(insert).toBeVisible();
    await input.dispatchEvent("compositionstart");
    await expect(insert).not.toBeVisible();
    await input.dispatchEvent("compositionend");
    await expect(insert).toBeVisible();

    await prompt.evaluate((element) => { element.textContent = "Name a country"; });
    await expect(prompt).toHaveText("Назовите страну");
    await expect(insert).not.toBeVisible();
    await input.fill("Франция");
    await expect(panel.getByRole("button", { name: "Использовать: France" })).toBeVisible();
    await prompt.evaluate((element) => { element.textContent = "Name a country that ends in X"; });
    await expect(prompt).toHaveText("Name a country that ends in X");
    await expect(panel.getByRole("button", { name: /^Использовать:/ })).toHaveCount(0);
    await expect(input).toHaveValue("Франция");
    await expect(page.locator("#clock")).toHaveText("20");
    await expect(nativeSubmit).toHaveAttribute("data-count", "1");

    await prompt.evaluate((element) => { element.textContent = "Name a film"; });
    await expect(prompt).toHaveText("Назовите фильм");
    await prompt.evaluate((element) => { if (element.firstChild) element.firstChild.nodeValue = "Name a film"; });
    await expect(prompt).toHaveText("Назовите фильм");
    await experimental.uncheck();
    await expect(prompt).toHaveText("Name a film");
    await expect(panel).toHaveCount(0);
    await expect(input).toHaveValue("Франция");
    expect(requests.filter((name) => name !== "/favicon.ico")).toEqual(["/"]);
  } finally {
    await context.close();
  }
});
