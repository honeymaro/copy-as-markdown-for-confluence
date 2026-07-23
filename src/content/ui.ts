// Injected UI: a "Copy as Markdown" button placed next to the page's Edit
// button in the header action bar, plus toast feedback. The button is a clone
// of the native Edit button so it matches Confluence's styling exactly; a
// self-styled fallback is used on pages without an Edit button (e.g. read-only).

const NS = 'cfmd';
const COPY_MARK = 'data-cfmd-copy-btn';

// Two-square "copy" glyph, drawn for a 0 0 16 16 viewBox (matches header icons).
const COPY_ICON_PATH =
  '<path fill="currentcolor" fill-rule="evenodd" clip-rule="evenodd" ' +
  'd="M10 1.5H4A1.5 1.5 0 0 0 2.5 3v8H4V3h6zM6.5 4.5A1.5 1.5 0 0 0 5 6v7A1.5 1.5 0 0 0 6.5 14.5H12A1.5 1.5 0 0 0 13.5 13V6A1.5 1.5 0 0 0 12 4.5zM6.5 6H12v7H6.5z"/>';

function ensureStyles(): void {
  if (document.getElementById(`${NS}-style`)) return;
  const style = document.createElement('style');
  style.id = `${NS}-style`;
  style.textContent = `
    .${NS}-copy-anchor { cursor: pointer; border-radius: 6px; }
    .${NS}-copy-anchor:hover { background: var(--ds-background-neutral-subtle-hovered, rgba(9,30,66,0.06)); }
    .${NS}-fallback-btn { display: inline-flex; align-items: center; gap: 6px;
      padding: 6px 10px; margin-left: 4px; border: none; border-radius: 6px;
      background: transparent; color: var(--ds-text-subtle, #505258);
      font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
    .${NS}-fallback-btn:hover { background: var(--ds-background-neutral-subtle-hovered, rgba(9,30,66,0.06)); }
    .${NS}-toast { position: fixed; right: 16px; bottom: 16px; z-index: 2147483001;
      padding: 10px 14px; border-radius: 8px; color: #fff; font-size: 13px;
      font-family: -apple-system, system-ui, sans-serif;
      box-shadow: 0 4px 12px rgba(9,30,66,0.24); opacity: 0; transform: translateY(6px);
      transition: opacity .15s ease, transform .15s ease; pointer-events: none; }
    .${NS}-toast.show { opacity: 1; transform: translateY(0); }
    .${NS}-toast.ok { background: #216e4e; }
    .${NS}-toast.err { background: #ae2a19; }
    .${NS}-tip { position: fixed; z-index: 2147483001; padding: 5px 9px; border-radius: 6px;
      color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap;
      font-family: -apple-system, system-ui, sans-serif;
      background: #172b4d; box-shadow: 0 4px 12px rgba(9,30,66,0.24);
      opacity: 0; transform: translate(-50%, -4px); pointer-events: none;
      transition: opacity .12s ease, transform .12s ease; }
    .${NS}-tip.show { opacity: 1; transform: translate(-50%, 0); }
    .${NS}-tip.err { background: #ae2a19; }
  `;
  document.documentElement.appendChild(style);
}

/** Replace the first text node under `root` with `text`; returns success. */
function setLabel(root: Node, text: string): boolean {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const node = walker.nextNode();
  if (node) {
    node.nodeValue = text;
    return true;
  }
  return false;
}

interface CloneResult {
  node: Element;
  after: Element;
}

/** Clone the native Edit button into a Copy-as-Markdown button. */
function buildFromEditButton(editAnchor: Element, onCopy: () => void): CloneResult | null {
  const container =
    editAnchor.closest('[data-testid="editIcon-action-container-without-separator"]') ||
    editAnchor.parentElement;
  if (!container) return null;

  const clone = container.cloneNode(true) as Element;
  clone.removeAttribute('data-testid');
  clone.setAttribute(COPY_MARK, '');

  const anchor = clone.querySelector('a, button') as HTMLElement | null;
  if (!anchor) return null;
  anchor.classList.add(`${NS}-copy-anchor`);
  anchor.removeAttribute('href');
  anchor.removeAttribute('id');
  anchor.removeAttribute('data-test-id');
  anchor.setAttribute('role', 'button');
  anchor.setAttribute('tabindex', '0');
  anchor.setAttribute('aria-label', 'Copy as Markdown');
  anchor.title = 'Copy as Markdown (Ctrl+Shift+M)';

  const svg = anchor.querySelector('svg');
  if (svg) svg.innerHTML = COPY_ICON_PATH;
  if (!setLabel(anchor, 'Copy MD')) anchor.append(document.createTextNode('Copy MD'));

  const trigger = (e: Event): void => {
    e.preventDefault();
    e.stopPropagation();
    onCopy();
  };
  anchor.addEventListener('click', trigger, true);
  anchor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') trigger(e);
  });

  return { node: clone, after: container };
}

/** Insert `newNode` right after `ref` in the DOM. */
function insertAfter(ref: Element, newNode: Element): void {
  ref.parentNode?.insertBefore(newNode, ref.nextSibling);
}

/** Self-styled fallback button for pages without an Edit button. */
function buildFallback(onCopy: () => void): HTMLButtonElement {
  ensureStyles();
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${NS}-fallback-btn`;
  btn.setAttribute(COPY_MARK, '');
  btn.setAttribute('aria-label', 'Copy as Markdown');
  btn.title = 'Copy as Markdown (Ctrl+Shift+M)';
  btn.innerHTML =
    `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">${COPY_ICON_PATH}</svg>` +
    '<span>Copy MD</span>';
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    onCopy();
  });
  return btn;
}

/** Inject the copy button once; idempotent via the COPY_MARK attribute. */
function injectCopyButton(onCopy: () => void): void {
  if (document.querySelector(`[${COPY_MARK}]`)) return;

  const editAnchor = document.querySelector('[data-test-id="fabric-edit-button"], #editPageLink');
  if (editAnchor) {
    const built = buildFromEditButton(editAnchor, onCopy);
    if (built) {
      insertAfter(built.after, built.node);
      return;
    }
  }

  // Fallback: prepend into the header actions row if it exists.
  const actions = document.querySelector('[data-testid="object-header-actions-container"]');
  if (actions) actions.insertBefore(buildFallback(onCopy), actions.firstChild);
}

/** Keep the copy button present next to Edit across React re-renders. */
export function installCopyButton({ onCopy }: { onCopy: () => void }): void {
  ensureStyles();
  let scheduled = false;
  const run = (): void => {
    scheduled = false;
    try {
      injectCopyButton(onCopy);
    } catch {
      /* Confluence markup drift — fail quietly */
    }
  };
  run();

  const observer = new MutationObserver(() => {
    if (scheduled) return;
    if (document.querySelector(`[${COPY_MARK}]`)) return; // still present, nothing to do
    scheduled = true;
    requestAnimationFrame(run);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export function toast(message: string, kind: 'ok' | 'error' = 'ok'): void {
  ensureStyles();
  let el = document.getElementById(`${NS}-toast`);
  if (!el) {
    el = document.createElement('div');
    el.id = `${NS}-toast`;
    document.body.appendChild(el);
  }
  el.className = `${NS}-toast ${kind === 'error' ? 'err' : 'ok'}`;
  el.textContent = message;
  // force reflow so the transition re-runs
  void el.offsetWidth;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el!.classList.remove('show'), 2200);
}

let tipTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Show a short-lived tooltip anchored just below the Copy MD button. Used for
 * copy feedback so it appears in context (works for the shortcut too). Falls
 * back to a corner toast if the button isn't on the page.
 */
export function tooltip(message: string, kind: 'ok' | 'error' = 'ok'): void {
  const anchor = document.querySelector<HTMLElement>(`[${COPY_MARK}]`);
  if (!anchor) {
    toast(message, kind);
    return;
  }
  ensureStyles();
  let el = document.getElementById(`${NS}-tip`);
  if (!el) {
    el = document.createElement('div');
    el.id = `${NS}-tip`;
    document.body.appendChild(el);
  }
  el.className = `${NS}-tip ${kind === 'error' ? 'err' : 'ok'}`;
  el.textContent = message;
  const r = anchor.getBoundingClientRect();
  el.style.left = `${Math.round(r.left + r.width / 2)}px`;
  el.style.top = `${Math.round(r.bottom + 8)}px`;
  void el.offsetWidth; // force reflow so the transition re-runs
  el.classList.add('show');
  if (tipTimer) clearTimeout(tipTimer);
  tipTimer = setTimeout(() => el!.classList.remove('show'), 1400);
}
