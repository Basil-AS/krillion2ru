import { translateMenuLabel, translateNavigationAriaLabel, translateNavigationLabel } from "../../i18n/navigation";

const ROOT = 'nav, [role="navigation"], #site-menu, .ds-intro-inner, .ds-tagline, .ds-subline, .ds-boot-title, .ds-boot-msg, .ds-next-btn, .hub-sub, .hub-back, .btn-quiet, .ds-hud, .ds-dock, .ds-card';
const CONTROL = 'a[href], button, [role="link"], [role="button"], .ds-hud .label, .ds-prompt-count, .ds-card .rnd, .ds-card .hint, .ds-tagline, .ds-subline, .ds-boot-title, .ds-boot-msg, .hub-sub, #site-menu h2, #site-menu p';
// Only localized site-menu text receives Cyrillic-friendly typography. Do not
// alter dimensions, controls, icons, native colors or untranslated elements.
const MENU_TEXT_STYLE = [
  ["font-family", 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'],
  ["letter-spacing", "0.035em"],
  ["line-height", "1.25"],
  ["overflow-wrap", "anywhere"],
] as const;
type StylePropertyChange = Readonly<{ property: string; original: string; originalPriority: string; applied: string; appliedPriority: string }>;
type MenuStyleChange = { count: number; properties: readonly StylePropertyChange[] };

const EXCLUDED = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [aria-live], [hidden], [aria-hidden="true"], script, style, svg, .prompt, [data-kr2-daily], [data-kr2-review]';

type Change = Readonly<{
  root: Element;
  control: Element;
  original: string;
  translated: string;
  menuScope: boolean;
  menuLabel?: HTMLElement;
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
  private readonly menuStyles = new Map<HTMLElement, MenuStyleChange>();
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
    if (change.menuLabel) this.releaseMenuTypography(change.menuLabel);
    // Detached nodes may later be reused. Restore them too, but never
    // overwrite a value the page has replaced in the meantime.
    if (node.data === change.translated) node.data = change.original;
  }

  private applyMenuTypography(node: Text): HTMLElement | undefined {
    const parent = node.parentElement;
    if (!(parent instanceof HTMLElement) || !parent.closest("#site-menu")) return undefined;
    // Do not change compound containers. Individual text spans can be styled
    // without inheriting the font into unrelated native content.
    if ([...parent.children].some((child) => !child.matches('svg, img, [aria-hidden="true"]'))) return undefined;
    const existing = this.menuStyles.get(parent);
    if (existing) {
      existing.count += 1;
      return parent;
    }
    const properties: StylePropertyChange[] = [];
    for (const [property, value] of MENU_TEXT_STYLE) {
      const original = parent.style.getPropertyValue(property);
      const originalPriority = parent.style.getPropertyPriority(property);
      parent.style.setProperty(property, value, "important");
      properties.push({
        property, original, originalPriority,
        applied: parent.style.getPropertyValue(property),
        appliedPriority: parent.style.getPropertyPriority(property),
      });
    }
    this.menuStyles.set(parent, { count: 1, properties });
    return parent;
  }

  private releaseMenuTypography(element: HTMLElement): void {
    const entry = this.menuStyles.get(element);
    if (!entry || --entry.count > 0) return;
    this.menuStyles.delete(element);
    for (const change of entry.properties) {
      if (element.style.getPropertyValue(change.property) !== change.applied ||
          element.style.getPropertyPriority(change.property) !== change.appliedPriority) continue;
      if (change.original) element.style.setProperty(change.property, change.original, change.originalPriority);
      else element.style.removeProperty(change.property);
    }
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
    const controls = root.matches(CONTROL) ? [root, ...root.querySelectorAll(CONTROL)] : [...root.querySelectorAll(CONTROL)];
    for (const control of controls) {
      const inMenu = !!control.closest("#site-menu");
      if (control.closest(EXCLUDED) || (!inMenu && control.querySelector(CONTROL))) continue;
      if (control.hasAttribute("aria-label")) eligibleAria.add(control);
      const walker = this.doc.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      let label: Text | undefined;
      let multiple = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!text.data.trim() || text.parentElement?.closest(EXCLUDED)) continue;
        if (inMenu) {
          // A static menu card can have a translated title and description.
          // Assign each exact text node to its nearest eligible control.
          if (text.parentElement?.closest(CONTROL) === control) eligible.set(text, control);
          continue;
        }
        if (label) {
          multiple = true;
          break;
        }
        label = text;
      }
      if (!inMenu && label && !multiple) eligible.set(label, control);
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
      const inMenu = !!control.closest("#site-menu");
      const existing = this.changes.get(node);
      if (existing?.root === root && existing.control === control &&
          existing.menuScope === inMenu && existing.translated === node.data) continue;
      if (existing) this.restore(node, existing);
      const original = node.data;
      const translated = inMenu ? translateMenuLabel(original) : translateNavigationLabel(original);
      if (translated === original) continue;
      const menuLabel = inMenu ? this.applyMenuTypography(node) : undefined;
      this.changes.set(node, { root, control, original, translated, menuScope: inMenu, menuLabel });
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
