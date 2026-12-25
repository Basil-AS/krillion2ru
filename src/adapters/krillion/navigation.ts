import { translateNavigationAriaLabel, translateNavigationLabel } from "../../i18n/navigation";

const ROOT = 'nav, [role="navigation"], #site-menu, .ds-intro-inner, .ds-hud, .ds-dock, .ds-card';
const CONTROL = 'a[href], button, [role="link"], [role="button"], .ds-hud .label, .ds-prompt-count, .ds-card .rnd, .ds-card .hint, .ds-tagline, #site-menu h2, #site-menu p';
const EXCLUDED = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [aria-live], [hidden], [aria-hidden="true"], script, style, svg, .prompt, [data-kr2-daily], [data-kr2-review]';

type Change = Readonly<{
  root: Element;
  control: Element;
  original: string;
  translated: string;
}>;

type AriaChange = Readonly<{
  root: Element;
  original: string;
  translated: string;
}>;

// Event-driven discovery handles menus added/replaced after hydration.
// Only text in exact navigation labels is modified. No polling.
export class NavigationLocalizer {
  private readonly roots = new Map<Element, MutationObserver>();
  private readonly changes = new Map<Text, Change>();
  private readonly ariaChanges = new Map<Element, AriaChange>();
  private readonly pending = new Set<Element>();
  private discovery?: MutationObserver;
  private refreshQueued = false;
  private enabled = false;

  constructor(private readonly doc: Document) {}

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    if (!enabled) {
      this.stop();
      return;
    }
    this.enabled = true;
    this.discovery = new MutationObserver((records) => {
      // Ignore text-only changes and ordinary game DOM updates. Watch only
      // element additions/removals relevant to discovery of navigation roots.
      for (const record of records) {
        if (record.target instanceof Element && record.target.closest(ROOT)) continue;
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (!(node instanceof Element)) continue;
          if (node.matches(ROOT) || node.querySelector(ROOT) || this.roots.has(node)) {
            this.scheduleRefresh();
            return;
          }
        }
      }
    });
    this.discovery.observe(this.doc, { childList: true, subtree: true });
    this.refresh();
  }

  refresh(): void {
    if (!this.enabled) return;
    const active = new Set(
      [...this.doc.querySelectorAll(ROOT)].filter(
        (root) => !root.parentElement?.closest(ROOT),
      ),
    );
    for (const [root, observer] of this.roots) {
      if (active.has(root)) continue;
      observer.disconnect();
      this.roots.delete(root);
      for (const [node, change] of this.changes) {
        if (change.root === root) this.restore(node, change);
      }
      for (const [el, change] of this.ariaChanges) {
        if (change.root === root) this.restoreAria(el, change);
      }
    }
    for (const root of active) {
      if (!this.roots.has(root)) {
        const observer = new MutationObserver((records) => {
          if (records.every((record) =>
            (record.type === "characterData" &&
              record.target instanceof Text &&
              this.changes.get(record.target)?.translated === record.target.data) ||
            (record.type === "attributes" &&
              record.attributeName === "aria-label" &&
              record.target instanceof Element &&
              this.ariaChanges.get(record.target)?.translated === record.target.getAttribute("aria-label"))
          )) return;
          this.schedule(root);
        });
        observer.observe(root, {
          subtree: true, childList: true, characterData: true,
          attributes: true,
          attributeFilter: ["role", "href", "contenteditable", "aria-live", "aria-hidden", "aria-label", "hidden"],
        });
        this.roots.set(root, observer);
      }
      this.scan(root);
    }
  }

  private scheduleRefresh(): void {
    if (this.refreshQueued) return;
    this.refreshQueued = true;
    queueMicrotask(() => {
      this.refreshQueued = false;
      this.refresh();
    });
  }

  private schedule(root: Element): void {
    if (this.pending.has(root)) return;
    this.pending.add(root);
    queueMicrotask(() => {
      this.pending.delete(root);
      if (!this.enabled || !this.roots.has(root)) return;
      if (!root.isConnected || !root.matches(ROOT) || root.parentElement?.closest(ROOT)) {
        this.scheduleRefresh();
        return;
      }
      this.scan(root);
    });
  }

  private restore(node: Text, change: Change): void {
    this.changes.delete(node);
    // Detached nodes may later be reused. Restore them too, but never
    // overwrite a value the page has replaced in the meantime.
    if (node.data === change.translated) node.data = change.original;
  }

  private restoreAria(element: Element, change: AriaChange): void {
    this.ariaChanges.delete(element);
    if (element.getAttribute("aria-label") === change.translated) {
      element.setAttribute("aria-label", change.original);
    }
  }

  private scan(root: Element): void {
    const eligible = new Map<Text, Element>();
    const eligibleAria = new Set<Element>();
    if (!root.closest(EXCLUDED) && root.hasAttribute("aria-label")) {
      eligibleAria.add(root);
    }
    for (const control of root.querySelectorAll(CONTROL)) {
      if (control.closest(EXCLUDED) || control.querySelector(CONTROL)) continue;
      if (control.hasAttribute("aria-label")) eligibleAria.add(control);
      const walker = this.doc.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      let label: Text | undefined;
      let multiple = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!text.data.trim() || text.parentElement?.closest(EXCLUDED)) continue;
        if (label) {
          multiple = true;
          break;
        }
        label = text;
      }
      if (label && !multiple) eligible.set(label, control);
    }

    // Restore moved, detached, hidden or now-ineligible labels before
    // processing newly eligible controls.
    for (const [node, change] of this.changes) {
      if (change.root === root && eligible.get(node) !== change.control) {
        this.restore(node, change);
      }
    }
    for (const [el, change] of this.ariaChanges) {
      if (change.root === root && !eligibleAria.has(el)) {
        this.restoreAria(el, change);
      }
    }
    for (const [node, control] of eligible) {
      const existing = this.changes.get(node);
      if (existing?.root === root && existing.control === control &&
          existing.translated === node.data) continue;
      if (existing) this.restore(node, existing);
      const original = node.data;
      const translated = translateNavigationLabel(original);
      if (translated === original) continue;
      this.changes.set(node, { root, control, original, translated });
      node.data = translated;
    }
    for (const el of eligibleAria) {
      const current = el.getAttribute("aria-label");
      if (current === null) continue;
      const existing = this.ariaChanges.get(el);
      if (existing?.root === root && existing.translated === current) continue;
      if (existing) this.restoreAria(el, existing);
      const original = el.getAttribute("aria-label");
      if (original === null) continue;
      const translated = translateNavigationAriaLabel(original);
      if (!translated || translated === original) continue;
      this.ariaChanges.set(el, { root, original, translated });
      el.setAttribute("aria-label", translated);
    }
  }

  stop(): void {
    this.enabled = false;
    this.discovery?.disconnect();
    this.discovery = undefined;
    for (const observer of this.roots.values()) observer.disconnect();
    this.roots.clear();
    this.pending.clear();
    for (const [node, change] of this.changes) this.restore(node, change);
    for (const [el, change] of this.ariaChanges) this.restoreAria(el, change);
  }
}
