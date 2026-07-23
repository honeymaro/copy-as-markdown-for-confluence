// Injects an "Export to Markdown" item into Confluence's native
// more-actions (•••) -> Export menu, next to the built-in "Word" / "PDF" items.
//
// Confluence renders these menus lazily in a React portal, so we watch for the
// menu appearing (MutationObserver) and clone the existing PDF/Word row to
// match its exact styling, relabel it, and wire our own click handler.
//
// This is the most Confluence-UI-dependent part of the extension. The menu is
// LOCALIZED, so we match "Word"/"PDF" as substrings (they stay in English even
// in a Korean UI: e.g. "Word로 내보내기", "PDF로 내보내기") rather than matching a
// full English label. If the markup changes, tune the selectors / regex below.

const MARK = 'data-cfmd-export-item';
// Match a menu row whose label contains "pdf" or "word" as a whole word
// (case-insensitive). Product names stay in English across locales, so this
// survives translation ("Word로 내보내기"), while word boundaries avoid false
// positives on substrings like "password" / "keyword" in unrelated menus.
const EXPORT_LABEL_RE = /\b(pdf|word)\b/i;
// Ignore anything longer than a plausible menu label to avoid false positives.
const MAX_LABEL_LEN = 40;

// Menu containers Confluence uses for the ••• / Export dropdowns.
const MENU_SELECTOR = [
  '[role="menu"]',
  '[data-testid="content-tools-dropdown-menu--content"]',
  '[data-testid*="dropdown-menu--content"]',
].join(', ');

const ITEM_SELECTOR = '[role="menuitem"], [role="menuitemradio"], button, a';

function labelOf(el: Element): string {
  return (el.textContent || '').replace(/\s+/g, ' ').trim();
}

function isMenuish(node: Node): boolean {
  if (node.nodeType !== 1) return false;
  const el = node as Element;
  return el.matches(MENU_SELECTOR) || el.matches('[role="menuitem"]') || el.querySelector(ITEM_SELECTOR) != null;
}

interface ExportAnchor {
  menu: Element;
  anchor: Element;
}

/** Locate a currently-visible PDF/Word export row that we haven't handled. */
function findExportAnchor(): ExportAnchor | null {
  const menus = document.querySelectorAll(MENU_SELECTOR);
  for (const menu of menus) {
    if (menu.querySelector(`[${MARK}]`)) continue; // already injected here
    for (const el of menu.querySelectorAll(ITEM_SELECTOR)) {
      const label = labelOf(el);
      if (!label || label.length > MAX_LABEL_LEN) continue;
      if (EXPORT_LABEL_RE.test(label)) return { menu, anchor: el };
    }
  }
  return null;
}

/** Swap the "PDF"/"Word" text inside a cloned row for "Markdown". */
function relabel(root: Node): boolean {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeValue && EXPORT_LABEL_RE.test(node.nodeValue)) {
      node.nodeValue = node.nodeValue.replace(/pdf|word/i, 'Markdown');
      return true;
    }
    node = walker.nextNode();
  }
  return false;
}

function closeMenus(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  const active = document.activeElement as HTMLElement | null;
  if (active && typeof active.blur === 'function') active.blur();
}

function injectItem(onExport: () => void): void {
  const found = findExportAnchor();
  if (!found) return;

  const { anchor } = found;
  const clone = anchor.cloneNode(true) as Element;
  clone.setAttribute(MARK, '');
  clone.removeAttribute('id');
  if (clone.tagName === 'A') clone.removeAttribute('href');
  if (!relabel(clone)) clone.textContent = 'Markdown';

  clone.addEventListener(
    'click',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      onExport();
      closeMenus();
    },
    true
  );

  anchor.parentNode?.insertBefore(clone, anchor.nextSibling);
}

/** Start watching for the Export menu and inject our item when it appears. */
export function installExportMenuItem({ onExport }: { onExport: () => void }): void {
  let scheduled = false;
  const run = (): void => {
    scheduled = false;
    try {
      injectItem(onExport);
    } catch {
      /* Confluence markup drift — fail quietly */
    }
  };

  const observer = new MutationObserver((mutations) => {
    if (scheduled) return;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (isMenuish(node)) {
          scheduled = true;
          requestAnimationFrame(run);
          return;
        }
      }
    }
  });

  observer.observe(document.body, { childList: true, subtree: true });
}
