// Decides WHAT to convert. All Confluence page-structure selectors live here,
// isolated so a Confluence UI change only touches this file.

// Ordered by preference: the modern Cloud renderer first, older fallbacks last.
const CONTENT_SELECTORS: string[] = [
  '.ak-renderer-document',
  '[data-testid="ContentBody"]',
  '#main-content',
  '.wiki-content',
  '[role="main"]',
  'main',
];

const TITLE_SELECTORS: string[] = [
  '[data-testid="title-text"]',
  '#title-text',
  '.ak-renderer-document ~ * h1',
  'header h1',
  'h1',
];

/** The main article/body element of the current Confluence page, or null. */
export function findContentRoot(): HTMLElement | null {
  for (const sel of CONTENT_SELECTORS) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el && (el.textContent || '').trim()) return el;
  }
  return null;
}

/** The page title as plain text (used for the export filename and H1). */
export function getPageTitle(): string {
  for (const sel of TITLE_SELECTORS) {
    const el = document.querySelector(sel);
    if (el && (el.textContent || '').trim()) return el.textContent!.trim();
  }
  return (document.title || 'confluence-page').replace(/\s*-\s*Confluence.*$/i, '').trim();
}

/**
 * If the user has a non-empty text selection, return a detached element
 * containing a clone of it; otherwise null.
 */
export function getSelectionElement(): HTMLDivElement | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const frag = sel.getRangeAt(0).cloneContents();
  const holder = document.createElement('div');
  holder.appendChild(frag);
  if (!(holder.textContent || '').trim()) return null;
  return holder;
}
