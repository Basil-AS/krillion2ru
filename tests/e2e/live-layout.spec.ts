import path from "node:path";
import { chromium, expect, type Page, test } from "@playwright/test";

const extensionPath = path.resolve(".output/chrome-mv3");

const LIVE_DOCK_CSS = `<style>
  .ds-dock { width: 100%; box-sizing: border-box; }
  .ds-dock-inner { display: flex; justify-content: center; align-items: center; gap: 8px; width: 100%; }
  .ds-timer { flex: 0 0 48px; text-align: center; }
  .ds-input-col { flex: 0 1 380px; min-width: 0; }
  .ds-input { width: 100%; box-sizing: border-box; }
  .ds-dive-btn { flex: none; }
</style>`;

const LIVE_DAILY_HTML = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Krillion Live Layout Fixture</title>${LIVE_DOCK_CSS}</head>
  <body>
    <div class="kr-ad-layout">
      <div class="ds-root" data-phase="intro" data-world="ocean">
        <div class="ds-intro-inner">
          <button type="button" class="ds-begin-btn">▼ BEGIN DESCENT ▼</button>
        </div>
        <div class="ds-stage" hidden>
          <div class="ds-world">
            <div class="ds-card ds-px">
              <div class="rnd">PROMPT 1 OF 7</div>
              <div class="prompt">Name a mythical sea creature</div>
              <div class="hint">▼ rarer answers sink deeper ▼</div>
            </div>
          </div>
        </div>
        <form class="ds-dock" hidden>
          <div class="ds-dock-inner">
            <div class="ds-timer" aria-label="Time remaining">11</div>
            <div class="ds-input-col">
              <input class="ds-input" placeholder="type one answer…" maxlength="256" aria-label="Your answer" value="">
            </div>
            <button type="submit" disabled class="ds-dive-btn">DIVE</button>
          </div>
        </form>
      </div>
    </div>
    <script>
      const root = document.querySelector(".ds-root");
      const intro = document.querySelector(".ds-intro-inner");
      const stage = document.querySelector(".ds-stage");
      const dock = document.querySelector(".ds-dock");
      const input = document.querySelector("input.ds-input");
      const btn = document.querySelector("button.ds-dive-btn");
      window.__submitted = [];
      document.querySelector(".ds-begin-btn").addEventListener("click", () => {
        root.dataset.phase = "answering";
        intro.hidden = true;
        stage.hidden = false;
        dock.hidden = false;
      });
      input.addEventListener("input", () => {
        btn.disabled = !input.value.trim();
      });
      dock.addEventListener("submit", (e) => {
        e.preventDefault();
        window.__submitted.push(input.value);
      });
    </script>
  </body>
</html>`;

const LIVE_PARTY_ROUND_HTML = `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Krillion Live Party Fixture</title>${LIVE_DOCK_CSS}</head>
  <body>
    <div class="ds-root pf-root" data-phase="answering" data-world="puffer">
      <div class="pf-door" hidden>
        <input class="ds-input" maxlength="16" placeholder="what the ring calls you" type="text" value="MyNick">
      </div>
      <div class="ds-stage">
        <div class="ds-world">
          <div class="ds-card ds-px">
            <div class="rnd">PROMPT 1 OF 7</div>
            <div class="prompt">Name a Christmas film</div>
          </div>
        </div>
      </div>
      <form class="ds-dock">
        <div class="ds-dock-inner">
          <div class="ds-timer" aria-label="Time remaining">11</div>
          <div class="ds-input-col">
            <input class="ds-input" placeholder="type one answer…" maxlength="256" aria-label="Your answer" value="">
          </div>
          <button type="submit" disabled class="ds-dive-btn">DIVE</button>
        </div>
      </form>
    </div>
    <script>
      const input = document.querySelector("form.ds-dock input.ds-input");
      const btn = document.querySelector("form.ds-dock button.ds-dive-btn");
      input.addEventListener("input", () => { btn.disabled = !input.value.trim(); });
    </script>
  </body>
</html>`;

async function expectPanelAligned(page: Page): Promise<void> {
  const panel = page.locator("[data-kr2-daily]");
  await expect(panel).toBeVisible();
  await expect.poll(async () => page.evaluate(() => {
    const overlay = document.querySelector("[data-kr2-daily]");
    const timer = document.querySelector(".ds-dock-inner .ds-timer");
    const submit = document.querySelector(".ds-dock-inner .ds-dive-btn");
    if (!overlay || !timer || !submit) return Number.POSITIVE_INFINITY;
    const panelRect = overlay.getBoundingClientRect();
    const timerRect = timer.getBoundingClientRect();
    const submitRect = submit.getBoundingClientRect();
    return Math.max(Math.abs(panelRect.left - timerRect.left), Math.abs(panelRect.right - submitRect.right));
  })).toBeLessThan(2);
}

test("live krillion.io split .ds-card + form.ds-dock layout works out of the box in Daily and Party", async () => {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  });
  try {
    // Mock Google Translate in browser context so test is deterministic and offline-safe
    await context.route("https://translate.googleapis.com/**", (route) => {
      const url = new URL(route.request().url());
      const q = url.searchParams.get("q") ?? "";
      const sl = url.searchParams.get("sl");
      const out =
        sl === "en" && q === "Name a mythical sea creature"
          ? "Назовите мифическое морское существо"
          : sl === "ru" && q === "кракен"
            ? "Kraken"
            : q;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([[[out, q]]]),
      });
    });

    await context.route("https://krillion.io/**", (route) => {
      const url = new URL(route.request().url());
      const body = url.pathname.startsWith("/party") ? LIVE_PARTY_ROUND_HTML : LIVE_DAILY_HTML;
      return route.fulfill({ contentType: "text/html", body });
    });

    const page = await context.newPage();
    // 1. Daily live layout: works OUT OF THE BOX without changing any settings!
    await page.goto("https://krillion.io/");
    await expect(page.locator(".ds-begin-btn")).toHaveText("▼ НАЧАТЬ ПОГРУЖЕНИЕ ▼");
    await page.locator(".ds-begin-btn").click();

    // Unknown prompt translates automatically via Google Translate
    await expect(page.locator(".ds-card .prompt")).toHaveText("Назовите мифическое морское существо");
    await expect(page.locator(".ds-card .rnd")).toHaveText("ВОПРОС 1 ИЗ 7");
    const dailyOriginal = page.locator(".ds-card .prompt + [data-kr2-prompt-orig]");
    await expect(dailyOriginal).toHaveText("Name a mythical sea creature");
    const origFontPx = await dailyOriginal.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(origFontPx).toBeGreaterThanOrEqual(19);
    await expect(dailyOriginal).toHaveAttribute("lang", "en");

    // Russian answer translates via Google and hands off on Enter
    const input = page.locator("form.ds-dock input.ds-input");
    await input.fill("кракен");
    await expect(page.locator("[data-kr2-daily]")).toContainText("Google: Kraken");
    // The full-width form/inner wrapper must not determine panel width.
    await expectPanelAligned(page);
    await input.press("Enter");
    expect(await page.evaluate(() => (window as unknown as { __submitted: string[] }).__submitted)).toEqual(["Kraken"]);

    // 2. Puffer Party active round: translates prompt & Russian answer via split dock
    await page.goto("https://krillion.io/party");
    await expect(page.locator(".ds-card .prompt")).toHaveText("Назовите рождественский фильм");
    const partyInput = page.locator("form.ds-dock input.ds-input");
    await partyInput.fill("Храбрая сердцем");
    await expect(page.locator("[data-kr2-daily]")).toContainText("Использовать: Brave");
    await expectPanelAligned(page);
    const partyOriginal = page.locator(".ds-card .prompt + [data-kr2-prompt-orig]");
    await expect(partyOriginal).toHaveText("Name a Christmas film");
    const partyOrigFontPx = await partyOriginal.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(partyOrigFontPx).toBeGreaterThanOrEqual(19);
    await page.setViewportSize({ width: 320, height: 640 });
    await expectPanelAligned(page);
    await expect(partyOriginal).toBeVisible();
    expect(await partyOriginal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    // A new visible prompt with typographic quotes is translated locally,
    // preserving the Latin sequence rather than treating it as a digit.
    await page.locator(".ds-card .prompt").evaluate((el) => { el.textContent = "Name an English word starting with “wr”"; });
    await expect(page.locator(".ds-card .prompt")).toHaveText("Назовите английское слово, начинающееся на «wr»");
    await expect(partyOriginal).toHaveText("Name an English word starting with “wr”");
    for (const [source, translated] of [
      ["Name an animal whose name starts with P", "Назовите животное, название которого начинается на букву «P»"],
      ["Name a present-day nationality that ends in -ian (like Canadian)", "Назовите современную национальность, английское название которой оканчивается на «-ian» (например, Canadian)"],
      ["Name a type of engineering", "Назовите направление инженерного дела"],
      ["Name a food you’d grate (kinds of cheese count once)", "Назовите продукт, который натирают на тёрке (все виды сыра считаются одним ответом)"],
    ] as const) {
      await page.locator(".ds-card .prompt").evaluate((el, text) => { el.textContent = text; }, source);
      await expect(page.locator(".ds-card .prompt")).toHaveText(translated);
      await expect(partyOriginal).toHaveText(source);
    }
  } finally {
    await context.close();
  }
});
