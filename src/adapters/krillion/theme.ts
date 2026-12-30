import { browser } from "wxt/browser";

const STYLE_ATTR = "data-kr2-theme";

// Injects a Cyrillic-only pixel @font-face (Pixelify Sans, SIL OFL-1.1) and appends it
// immediately after krillion.io's native VT323 font in --font-display / --font-mono-ui.
// Latin glyphs keep 100% original VT323; Cyrillic glyphs render in matching pixel style.
export function syncNativeFontTheme(doc: Document, enabled: boolean): void {
  const existing = doc.querySelector<HTMLStyleElement>(`style[${STYLE_ATTR}]`);
  if (!enabled) {
    existing?.remove();
    return;
  }
  if (existing) return;

  let fontUrl = "";
  try {
    fontUrl = browser.runtime.getURL("/fonts/pixelify-sans-cyrillic.woff2" as never);
  } catch {
    return;
  }
  if (!fontUrl) return;

  const style = doc.createElement("style");
  style.setAttribute(STYLE_ATTR, "");
  style.textContent = [
    "@font-face{",
    '  font-family:"Kr2PixelCyr";',
    `  src:url("${fontUrl}") format("woff2");`,
    "  font-weight:400 700;",
    "  font-style:normal;",
    "  font-display:swap;",
    "  unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116;",
    "}",
    ":root,html,body{",
    '  --font-display:"VT323","Kr2PixelCyr","VT323 Fallback",monospace !important;',
    '  --font-mono-ui:"VT323","Kr2PixelCyr","VT323 Fallback",monospace !important;',
    "}",
  ].join("\n");
  (doc.head ?? doc.documentElement).append(style);
}
