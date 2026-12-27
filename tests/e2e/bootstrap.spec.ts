import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium, expect, test } from "@playwright/test";

const extensionPath = path.resolve(".output/chrome-mv3");
const fixture = readFileSync("tests/fixtures/navigation.html", "utf8");

test("installed MV3 extension handles native controls, remounts and disable", async () => {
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
      route.fulfill({ contentType: "text/html", body: fixture }),
    );
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("https://krillion.io/");
    await expect(page.locator("#native")).toHaveText("Ежедневная игра");
    await expect(page.locator("#packs")).toContainText("Тематические наборы");
    await expect(page.locator("#menu-localized")).toHaveText("Тематические наборы");
    await expect(page.locator("#menu-localized")).toHaveCSS("font-family", /system-ui/);
    await expect(page.locator("#menu-localized")).not.toHaveCSS("letter-spacing", "3px");
    await expect(page.locator("#menu-merch")).toContainText("Мерч");
    await expect(page.locator("#menu-merch")).toContainText("Футболки, свитшоты и кепки");
    await expect(page.locator("#menu-merch")).toHaveAttribute("href", "/merch");
    await expect(page.locator("#menu-original")).toHaveCSS("letter-spacing", "3px");
    expect(await page.locator("#site-menu").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator("#live")).toHaveText("Settings");
    await expect(page.getByRole("main")).toContainText("Name a movie");
    await expect(page.locator("#answer")).toHaveValue("Example");
    await page.locator("#native").click();
    await expect(page.locator("#native")).toHaveAttribute("data-clicked", "yes");

    await page.locator("#native").evaluate((element) => { element.textContent = "Friends"; });
    await expect(page.locator("#native")).toHaveText("Друзья");
    await page.evaluate(() => {
      const native = document.querySelector("#native");
      const main = document.querySelector("#main");
      if (native && main) main.append(native);
      document.querySelector("#menu")?.remove();
      const nav = document.createElement("nav");
      nav.id = "replacement";
      const link = document.createElement("a");
      link.id = "new-archive";
      link.href = "/archive";
      link.textContent = "Archive";
      nav.append(link);
      document.body.prepend(nav);
    });
    await expect(page.locator("#native")).toHaveText("Friends");
    await expect(page.locator("#new-archive")).toHaveText("Архив");

    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const extensionId = new URL(worker.url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    const toggle = popup.getByRole("checkbox", { name: "Русский интерфейс" });
    await expect(toggle).toBeChecked();
    await toggle.uncheck();
    await expect(page.locator("#new-archive")).toHaveText("Archive");
    await expect(page.locator("#menu-localized")).toHaveText("THEMED PACKS");
    await expect(page.locator("#menu-localized")).toHaveCSS("letter-spacing", "3px");
    await expect(page.locator("#menu-localized")).toHaveCSS("font-family", "monospace");
    await expect(page.locator("#menu-merch")).toContainText("Tees, sweats & caps");
    await toggle.check();
    await expect(page.locator("#new-archive")).toHaveText("Архив");
    await page.locator("#new-archive").evaluate((element) => { element.setAttribute("aria-live", "polite"); });
    await expect(page.locator("#new-archive")).toHaveText("Archive");
    await page.locator("#new-archive").evaluate((element) => { element.removeAttribute("aria-live"); });
    await expect(page.locator("#new-archive")).toHaveText("Архив");
    await page.locator("#new-archive").evaluate((element) => { element.textContent = "Untranslated"; });
    await toggle.uncheck();
    await expect(page.locator("#new-archive")).toHaveText("Untranslated");
    await expect(page.locator("#native")).toHaveText("Friends");
    await expect(page.locator("#answer")).toHaveValue("Example");
  } finally {
    await context.close();
  }
});
