import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const extensionPath = path.resolve(".output/chrome-mv3");

test("installed MV3 extension localizes navigation and restores it on disable", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
    ],
  });
  try {
    await context.route("https://krillion.io/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><html><body><nav><button id="native">Daily Dive</button><a href="/archive">Archive</a></nav><main><p>Name a movie</p><p>Settings</p><input id="answer" value="Brave"></main></body></html>',
      }),
    );
    const page = await context.newPage();
    await page.goto("https://krillion.io/");
    await expect(page.getByRole("navigation").getByRole("button")).toHaveText("Ежедневная игра");
    await expect(page.getByRole("main")).toContainText("Name a movie");
    await expect(page.getByRole("main")).toContainText("Settings");
    await expect(page.locator("#answer")).toHaveValue("Brave");

    await page.locator("#native").evaluate((element) => { element.textContent = "Friends"; });
    await expect(page.locator("#native")).toHaveText("Друзья");

    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const toggle = popup.getByRole("checkbox", { name: "Русский интерфейс" });
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
    await expect(page.locator("#native")).toHaveText("Friends");
    await expect(page.getByRole("navigation").getByRole("link")).toHaveText("Archive");
    await toggle.check();
    await expect(page.locator("#native")).toHaveText("Друзья");
    await expect(page.getByRole("main")).toContainText("Settings");
  } finally {
    await context.close();
  }
});
