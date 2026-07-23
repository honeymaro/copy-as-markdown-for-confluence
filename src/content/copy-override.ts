// When enabled in the popup, intercepts the browser "copy" event (Ctrl/Cmd+C,
// context-menu copy, ...) on Confluence pages: if a non-empty text selection
// lives inside the rendered page content, the clipboard gets Markdown instead
// of the default HTML/plain text. Copying inside editors/inputs is left alone.

import { htmlToMarkdown } from '../convert/index.ts';
import { getSelectionElement, findContentRoot } from './locate.ts';
import { getSettings, onSettingsChanged } from '../shared/settings.ts';

let enabled = false;

/** True only when the selection is inside the page body (not an editor/input). */
function selectionInContent(): boolean {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
  const root = findContentRoot();
  if (!root) return false;
  const anchor = sel.anchorNode;
  const el = anchor && (anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement);
  if (!el) return false;
  if (el.closest('input, textarea, [contenteditable="true"], .ProseMirror')) return false;
  return root.contains(el);
}

function onCopy(e: ClipboardEvent): void {
  if (!enabled || !selectionInContent()) return;
  const holder = getSelectionElement();
  if (!holder) return;
  const md = htmlToMarkdown(holder).trim();
  if (!md) return;
  e.preventDefault();
  e.clipboardData?.setData('text/plain', md);
}

export function installCopyOverride(): void {
  void getSettings().then((s) => {
    enabled = s.overrideCopy;
  });
  onSettingsChanged((s) => {
    enabled = s.overrideCopy;
  });
  document.addEventListener('copy', onCopy, true);
}
