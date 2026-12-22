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
