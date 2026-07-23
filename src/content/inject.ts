// Content-script entry point. Thin orchestration: wires the UI + shortcut to
// locate -> convert -> copy/download.

import { findContentRoot, getSelectionElement, getPageTitle } from './locate.ts';
import { htmlToMarkdown } from '../convert/index.ts';
import { copyText } from '../actions/copy.ts';
import { downloadMarkdown } from '../actions/download.ts';
import { installCopyButton, toast, tooltip } from './ui.ts';
import { installExportMenuItem } from './menu.ts';
import { installCopyOverride } from './copy-override.ts';

interface BuiltMarkdown {
  md: string;
  isSelection: boolean;
}

/** Build markdown for the current context. */
function buildMarkdown(): BuiltMarkdown | null {
  const selection = getSelectionElement();
  if (selection) {
    const md = htmlToMarkdown(selection);
    return md.trim() ? { md, isSelection: true } : null;
  }
  const root = findContentRoot();
  if (!root) return null;
  const title = getPageTitle();
  const body = htmlToMarkdown(root);
  const md = title ? `# ${title}\n\n${body}` : body;
  return { md, isSelection: false };
}

async function doCopy(): Promise<void> {
  const result = buildMarkdown();
  if (!result) {
    tooltip('No content to copy', 'error');
    return;
  }
  const ok = await copyText(result.md);
  if (ok) {
    tooltip(result.isSelection ? 'Selection copied' : 'Copied');
  } else {
    tooltip('Copy failed', 'error');
  }
}

function doExport(): void {
  const result = buildMarkdown();
  if (!result) {
    toast('Could not find page content to convert', 'error');
    return;
  }
  downloadMarkdown(getPageTitle(), result.md);
  toast('Exported as Markdown');
}

function onKeydown(e: KeyboardEvent): void {
  // Ctrl+Shift+M (Cmd+Shift+M on macOS) -> copy
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.shiftKey && (e.key === 'M' || e.key === 'm')) {
    e.preventDefault();
    void doCopy();
  }
}

function init(): void {
  installCopyButton({ onCopy: doCopy });
  installExportMenuItem({ onExport: doExport });
  installCopyOverride();
  window.addEventListener('keydown', onKeydown, true);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
