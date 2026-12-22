import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const fixture = readFileSync("tests/fixtures/daily.html", "utf8");
const extensionPath = path.resolve(".output/chrome-mv3");

type WorkerScope = typeof globalThis & {
  chrome: { storage: { local: { set(values: Record<string, unknown>): Promise<void> } } };
};

test("ambiguity candidate buttons, Enter one-action handoff, bilingual/original modes, and verdict localization", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    await context.route("https://krillion.io/**", (route) =>
      route.fulfill({ contentType: "text/html", body: fixture }),
    );
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const setSettings = (patch: Record<string, unknown>) =>
      worker.evaluate(async (settings) => {
        await (globalThis as WorkerScope).chrome.storage.local.set({ "krillion2ru.settings.v1": settings });
      }, { schemaVersion: 1, enabled: true, experimentalDaily: true, exactNativeHandoff: true, ...patch });

    await setSettings({ displayMode: "bilingual" });
    const page = await context.newPage();
    await page.goto("https://krillion.io/");
    await page.bringToFront();

    const prompt = page.locator(".prompt");
    const input = page.locator(".ds-input");
    const panel = page.locator("[data-kr2-daily]");

    // Bilingual mode keeps both localized prompt and visible original English
    await expect(prompt).toHaveText("Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)");
    await expect(panel.locator("span[lang=en]")).toBeVisible();

    // Ambiguous title displays explicit candidate buttons instead of guessing
    await input.fill("Крепкий орешек");
    const dieHard = panel.getByRole("button", { name: "Выбрать: Die Hard (1988)", exact: true });
    const toughNut = panel.getByRole("button", { name: "Выбрать: Tough Nut (1968)", exact: true });
    await expect(dieHard).toBeVisible();
    await expect(toughNut).toBeVisible();
    await dieHard.click();
    await expect(input).toHaveValue("Die Hard (1988)");
    await expect(page.locator(".ds-dive-btn")).not.toHaveAttribute("data-count", /.+/);

    // One-action Enter handoff substitutes ready local equivalent synchronously before page listener
    await page.evaluate(() => {
      const inp = document.querySelector<HTMLInputElement>(".ds-input");
      inp?.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          inp.dataset.enterSubmitted = inp.value;
        }
      });
    });
    await input.fill("Храбрая сердцем");
    await expect(panel.getByRole("button", { name: "Использовать: Brave" })).toBeVisible();
    await input.press("Enter");
    await expect(input).toHaveValue("Brave");
    await expect(input).toHaveAttribute("data-enter-submitted", "Brave");

    // Verdict / correction status localization preserves canonical English answer
    await page.evaluate(() => {
      const card = document.querySelector(".ds-card");
      const verdict = document.createElement("div");
      verdict.className = "ds-correction-panel";
      verdict.textContent = "Did you mean: Brave?";
      card?.append(verdict);
    });
    await expect(page.locator(".ds-correction-panel")).toHaveText("Возможно, вы имели в виду: Brave?");

    // Original mode restores prompt & verdict while keeping draft translation active
    await setSettings({ displayMode: "original" });
    await expect(prompt).toHaveText("Name a movie starring a woman (2,000+ IMDb votes)");
    await expect(page.locator(".ds-correction-panel")).toHaveText("Did you mean: Brave?");
    await input.fill("Начало");
    await expect(panel.getByRole("button", { name: "Использовать: Inception" })).toBeVisible();
  } finally {
    await context.close();
  }
});
