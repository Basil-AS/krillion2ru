// Completed-round review localizer and explicit JSON/CSV exporter.
// Activates ONLY on completed containers (.ds-done, .ds-reveal) without editable inputs.
// Uses IntersectionObserver for lazy translation of visible revealed rows.

import { lookupLocalRussianTitle } from "../../entities/local";
import { serializeReviewCsv, serializeReviewJson } from "../../review/export";
import { extractCompletedReview, hasEditableActiveInput } from "../../review/parser";

const REVIEW_CONTAINER = ".ds-done, .ds-reveal";
const REVIEW_ITEM = ".ds-reveal-item, .ds-answer-row, li[data-answer], .ds-row";
const OWN_ATTR = "data-kr2-review";

function triggerDownload(doc: Document, filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  doc.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class ReviewLocalizer {
  private enabled = false;
  private observer?: MutationObserver;
  private intersection?: IntersectionObserver;
  private readonly mounted = new Map<Element, HTMLDivElement>();
  private readonly annotations = new Set<HTMLSpanElement>();
  private queued = false;

  constructor(private readonly doc: Document) {}

  setEnabled(enabled: boolean): void {
    if (!enabled) {
      this.stop();
      return;
    }
    if (this.enabled) return;
    this.enabled = true;
    if (typeof IntersectionObserver === "function") {
      this.intersection = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            this.annotateRow(entry.target);
            this.intersection?.unobserve(entry.target);
          }
        }
      });
    }
    this.observer = new MutationObserver(() => this.schedule());
    this.observer.observe(this.doc, { childList: true, subtree: true });
    this.refresh();
  }

  private schedule(): void {
    if (this.queued || !this.enabled) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.refresh();
    });
  }

  refresh(): void {
    if (!this.enabled) return;
    const containers = [...this.doc.querySelectorAll(REVIEW_CONTAINER)].filter(
      (el) => !el.parentElement?.closest(REVIEW_CONTAINER) && !hasEditableActiveInput(el),
    );
    const activeSet = new Set(containers);

    for (const [container, toolbar] of this.mounted) {
      if (!activeSet.has(container) || !container.isConnected) {
        toolbar.remove();
        this.mounted.delete(container);
      }
    }

    for (const container of containers) {
      const rows = container.querySelectorAll(REVIEW_ITEM);
      for (const row of rows) {
        if (row.querySelector(`[${OWN_ATTR}-gloss]`)) continue;
        if (this.intersection) this.intersection.observe(row);
        else this.annotateRow(row);
      }
      if (!this.mounted.has(container)) {
        this.mountToolbar(container);
      }
    }
  }

  private annotateRow(row: Element): void {
    if (!this.enabled || !row.isConnected || row.querySelector(`[${OWN_ATTR}-gloss]`)) return;
    const target = row.querySelector(".ds-answer-text, .ds-canonical, [data-answer-text]") ?? row;
    const canonical = (target.getAttribute("data-kr2-orig") ?? target.textContent ?? "").trim();
    if (!canonical) return;
    const ru = lookupLocalRussianTitle(canonical);
    if (!ru || ru.toLowerCase() === canonical.toLowerCase()) return;
    const gloss = this.doc.createElement("span");
    gloss.setAttribute(`${OWN_ATTR}-gloss`, "1");
    gloss.textContent = ` (${ru})`;
    gloss.style.cssText = "opacity:0.85;font-size:0.9em;margin-left:4px";
    target.append(gloss);
    this.annotations.add(gloss);
  }

  private mountToolbar(container: Element): void {
    const bar = this.doc.createElement("div");
    bar.setAttribute(OWN_ATTR, "1");
    bar.style.cssText =
      "display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;align-items:center;font:13px/1.3 system-ui,sans-serif";

    const jsonBtn = this.doc.createElement("button");
    jsonBtn.type = "button";
    jsonBtn.textContent = "Экспорт JSON";
    jsonBtn.setAttribute("data-kr2-export", "json");
    jsonBtn.style.cssText =
      "min-height:36px;padding:6px 12px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;cursor:pointer";
    jsonBtn.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      const data = extractCompletedReview(container, this.doc.location);
      if (!data) return;
      triggerDownload(
        this.doc,
        `krillion-review-${data.mode}.json`,
        serializeReviewJson(data),
        "application/json;charset=utf-8",
      );
    });

    const csvBtn = this.doc.createElement("button");
    csvBtn.type = "button";
    csvBtn.textContent = "Экспорт CSV";
    csvBtn.setAttribute("data-kr2-export", "csv");
    csvBtn.style.cssText = jsonBtn.style.cssText;
    csvBtn.addEventListener("click", (event) => {
      if (!event.isTrusted) return;
      const data = extractCompletedReview(container, this.doc.location);
      if (!data) return;
      triggerDownload(
        this.doc,
        `krillion-review-${data.mode}.csv`,
        serializeReviewCsv(data),
        "text/csv;charset=utf-8",
      );
    });

    bar.append(jsonBtn, csvBtn);
    container.append(bar);
    this.mounted.set(container, bar);
  }

  stop(): void {
    this.enabled = false;
    this.observer?.disconnect();
    this.observer = undefined;
    this.intersection?.disconnect();
    this.intersection = undefined;
    for (const [, toolbar] of this.mounted) toolbar.remove();
    this.mounted.clear();
    for (const gloss of this.annotations) gloss.remove();
    this.annotations.clear();
  }
}
