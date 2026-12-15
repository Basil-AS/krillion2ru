import { translateNavigationLabel } from "../../i18n/navigation";

const ROOT = 'nav, [role="navigation"]';
const CONTROL = 'a[href], button, [role="link"], [role="button"]';
const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [aria-live]';

type Change = Readonly<{ original: string; translated: string }>;

// Only change exact labels in navigation controls. Keep the actual nodes,
// event handlers, links, input fields and all gameplay state intact.
export class NavigationLocalizer {
  private readonly roots = new Map<Element, MutationObserver>();
  private readonly changes = new Map<Text, Change>();
  private readonly pending = new Set<Element>();
  private discovery?: MutationObserver;
  private discoveryTimer?: ReturnType<typeof setTimeout>;
  private enabled = false;

  constructor(private readonly doc: Document) {}

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (enabled) this.refresh();
    else this.stop();
  }

  refresh(): void {
    if (!this.enabled) return;
    for (const [root, observer] of this.roots) {
      if (!root.isConnected) {
        observer.disconnect();
        this.roots.delete(root);
      }
    }
    for (const node of this.changes.keys()) {
      if (!node.isConnected) this.changes.delete(node);
    }
    for (const root of this.doc.querySelectorAll(ROOT)) {
      if (root.parentElement?.closest(ROOT)) continue;
      if (!this.roots.has(root)) {
        const observer = new MutationObserver(() => this.schedule(root));
        observer.observe(root, { subtree: true, childList: true, characterData: true });
        this.roots.set(root, observer);
      }
      this.scan(root);
    }
    if (this.roots.size > 0) this.stopDiscovery();
    else this.discoverBriefly();
  }

  private schedule(root: Element): void {
    if (this.pending.has(root)) return;
    this.pending.add(root);
    queueMicrotask(() => {
      this.pending.delete(root);
      if (this.enabled && root.isConnected && this.roots.has(root)) this.scan(root);
    });
  }

  private scan(root: Element): void {
    for (const node of this.changes.keys()) {
      if (!node.isConnected) this.changes.delete(node);
    }
    for (const control of root.querySelectorAll(CONTROL)) {
      if (control.closest(EDITABLE) || control.querySelector(EDITABLE)) continue;
      const walker = this.doc.createTreeWalker(control, NodeFilter.SHOW_TEXT);
      let label: Text | undefined;
      let multiple = false;
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node as Text;
        if (!text.data.trim()) continue;
        if (label) {
          multiple = true;
          break;
        }
        label = text;
      }
      if (!label || multiple) continue;
      const existing = this.changes.get(label);
      if (existing?.translated === label.data) continue;
      this.changes.delete(label);
      const original = label.data;
      const translated = translateNavigationLabel(original);
      if (translated === original) continue;
      this.changes.set(label, { original, translated });
      label.data = translated;
    }
  }

  private discoverBriefly(): void {
    if (this.discovery) return;
    // Startup/hydration only. Once a navigation root appears, observe the
    // root itself. Never keep a whole-document polling loop alive.
    this.discovery = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && (node.matches(ROOT) || node.querySelector(ROOT))) {
            this.refresh();
            return;
          }
        }
      }
    });
    this.discovery.observe(this.doc, { childList: true, subtree: true });
    this.discoveryTimer = setTimeout(() => this.stopDiscovery(), 5000);
  }

  private stopDiscovery(): void {
    this.discovery?.disconnect();
    this.discovery = undefined;
    if (this.discoveryTimer !== undefined) clearTimeout(this.discoveryTimer);
    this.discoveryTimer = undefined;
  }

  stop(): void {
    this.enabled = false;
    this.stopDiscovery();
    for (const observer of this.roots.values()) observer.disconnect();
    this.roots.clear();
    this.pending.clear();
    // Do not overwrite text that the page has since replaced.
    for (const [node, change] of this.changes) {
      if (node.isConnected && node.data === change.translated) node.data = change.original;
    }
    this.changes.clear();
  }
}
