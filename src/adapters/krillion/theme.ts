import { browser } from "wxt/browser";

const STYLE_ATTR = "data-kr2-theme";

// Injects a Cyrillic-only terminal @font-face derived from VT323's exact pixel grid & metrics
// (SIL OFL-1.1, renamed Kr2TerminalCyr) immediately after krillion.io's native VT323 font.
// Latin glyphs keep 100% original VT323; Cyrillic glyphs render 1:1 in the exact same style.
export function syncNativeFontTheme(doc: Document, enabled: boolean): void {
  const existing = doc.querySelector<HTMLStyleElement>(`style[${STYLE_ATTR}]`);
  if (!enabled) {
    existing?.remove();
    return;
  }
  if (existing) return;

  let fontUrl = "";
  try {
    fontUrl = browser.runtime.getURL("/fonts/kr2-terminal-cyr.woff2" as never);
  } catch {
    return;
  }
  if (!fontUrl) return;

  const style = doc.createElement("style");
  style.setAttribute(STYLE_ATTR, "");
  style.textContent = [
    "@font-face{",
    '  font-family:"Kr2TerminalCyr";',
    `  src:url("${fontUrl}") format("woff2");`,
    "  font-weight:400;",
    "  font-style:normal;",
    "  font-display:swap;",
    "  unicode-range:U+0400-045F,U+2116;",
    "}",
    ":root,html,body{",
    '  --font-display:"VT323","Kr2TerminalCyr","VT323 Fallback",monospace !important;',
    '  --font-mono-ui:"VT323","Kr2TerminalCyr","VT323 Fallback",monospace !important;',
    "}",
  ].join("\n");
  (doc.head ?? doc.documentElement).append(style);
}
