// Confluence-specific Turndown rules.
//
// This module knows about how Confluence Cloud RENDERS content in the DOM
// (class names / data-* attributes on the rendered page). Everything is
// written defensively with multiple selector fallbacks, and unknown content
// always falls back to its text so nothing is silently lost.
//
// If Confluence changes its rendered markup, the selectors below are the only
// thing that should need tuning.

import type TurndownService from 'turndown';

// Structural (duck-typed) DOM shape. Turndown runs on the real DOM in the
// browser and on `@mixmark-io/domino` under Node tests, so we avoid `instanceof`
// and only rely on the members we actually touch.
interface DomLike {
  nodeName: string;
  textContent: string | null;
  className?: unknown;
  checked?: boolean;
  getAttribute?(name: string): string | null;
  querySelector?(selector: string): DomLike | null;
}

const asDom = (node: unknown): DomLike => node as DomLike;

/** Prefix every line of `text` with `prefix` (used for blockquotes/panels). */
function prefixLines(text: string, prefix: string): string {
  return text
    .trim()
    .split('\n')
    .map((line) => (line.length ? prefix + line : prefix.trimEnd()))
    .join('\n');
}

function attr(node: DomLike, name: string): string | null {
  return typeof node.getAttribute === 'function' ? node.getAttribute(name) : null;
}

function className(node: DomLike): string {
  return typeof node.className === 'string' ? node.className : '';
}

function hasClass(node: DomLike, re: RegExp): boolean {
  return re.test(className(node));
}

const PANEL_LABELS: Record<string, string> = {
  info: 'ℹ️ Info',
  note: '📝 Note',
  warning: '⚠️ Warning',
  error: '❌ Error',
  success: '✅ Success',
  tip: '💡 Tip',
};

function detectLanguage(node: DomLike): string {
  const direct =
    attr(node, 'data-language') ||
    attr(node, 'data-code-lang') ||
    attr(node, 'data-syntaxhighlighter-params');
  if (direct) return direct.trim().toLowerCase();

  const cls = className(node);
  const m = /(?:language|lang|brush:)[-\s]?([a-z0-9+#]+)/i.exec(cls);
  if (m) return m[1].toLowerCase();

  // Look for a child carrying the language hint.
  if (typeof node.querySelector === 'function') {
    const child = node.querySelector('[data-language], [data-code-lang], code[class*="language-"]');
    if (child) {
      const childLang = attr(child, 'data-language') || attr(child, 'data-code-lang');
      if (childLang) return childLang.trim().toLowerCase();
      const cm = /language-([a-z0-9+#]+)/i.exec(className(child));
      if (cm) return cm[1].toLowerCase();
    }
  }
  return '';
}

/** Register every Confluence rule on a TurndownService instance. */
export function applyConfluenceRules(td: TurndownService): void {
  // --- List item paragraphs ---
  // Confluence wraps each list item's text in <p>, which turndown treats as a
  // block and separates with blank lines (a "loose" list). Render a <p> that is
  // a direct child of <li> inline so items stay tight (single line breaks).
  td.addRule('cf-list-paragraph', {
    filter: (node) => {
      const el = node as unknown as { nodeName: string; parentNode: { nodeName?: string } | null };
      return el.nodeName === 'P' && el.parentNode?.nodeName === 'LI';
    },
    replacement: (content) => content,
  });

  // --- Table cells ---
  // Confluence wraps cell text in <p>, so the GFM plugin's cell rule emits
  // block newlines that break the single-line table syntax. Flatten to one
  // line (escaping pipes) and add the leading `|` for the first cell in a row.
  td.addRule('cf-table-cell', {
    filter: ['th', 'td'],
    replacement: (content, node) => {
      const text = content
        .trim()
        .replace(/\s*\n+\s*/g, ' ')
        .replace(/\|/g, '\\|');
      const hasPrev = (node as unknown as { previousSibling: Node | null }).previousSibling != null;
      return `${hasPrev ? ' ' : '| '}${text} |`;
    },
  });

  // --- Remove-only rules (must run so their content is stripped from parents) ---

  // Task checkbox controls: the marker is reconstructed by the task-item rule.
  td.addRule('cf-strip-task-control', {
    filter: (node) => node.nodeName === 'INPUT' && attr(asDom(node), 'type') === 'checkbox',
    replacement: () => '',
  });

  // Expand/collapse title element (re-emitted as <summary> by the expand rule).
  td.addRule('cf-strip-expand-title', {
    filter: (node) =>
      hasClass(asDom(node), /ak-editor-expand__title|expand-control-text/) ||
      attr(asDom(node), 'data-testid') === 'expand-title',
    replacement: () => '',
  });

  // --- Code blocks ---
  td.addRule('cf-code-block', {
    filter: (node) => {
      const n = asDom(node);
      return (
        n.nodeName === 'PRE' ||
        hasClass(n, /\bcode-block\b|code-macro|ak-renderer-codeBlock/) ||
        attr(n, 'data-code-block') != null ||
        attr(n, 'data-ds--code--code-block') != null
      );
    },
    replacement: (_content, node) => {
      const n = asDom(node);
      const lang = detectLanguage(n);
      const code = (n.textContent || '').replace(/\n+$/, '');
      return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
    },
  });

  // --- Task lists (checkbox items) ---
  td.addRule('cf-task-item', {
    filter: (node) => {
      const n = asDom(node);
      if (attr(n, 'data-task-local-id') != null) return true;
      if (attr(n, 'data-task-state') != null) return true;
      if (
        n.nodeName === 'LI' &&
        typeof n.querySelector === 'function' &&
        n.querySelector('input[type="checkbox"]')
      ) {
        return true;
      }
      return false;
    },
    replacement: (content, node) => {
      const n = asDom(node);
      const state = (attr(n, 'data-task-state') || '').toUpperCase();
      let done = state === 'DONE' || state === 'CHECKED';
      if (!done && typeof n.querySelector === 'function') {
        const box = n.querySelector('input[type="checkbox"]');
        if (box && box.checked) done = true;
      }
      if (!done && attr(n, 'aria-checked') === 'true') done = true;
      const text = content.replace(/\s+/g, ' ').trim();
      return `- [${done ? 'x' : ' '}] ${text}\n`;
    },
  });

  // --- Panels / info macros ---
  td.addRule('cf-panel', {
    filter: (node) => {
      const n = asDom(node);
      return attr(n, 'data-panel-type') != null || hasClass(n, /ak-editor-panel\b|confluence-information-macro\b/);
    },
    replacement: (content, node) => {
      const n = asDom(node);
      let type = (attr(n, 'data-panel-type') || '').toLowerCase();
      if (!type) {
        const cm = /confluence-information-macro-(\w+)/.exec(className(n));
        if (cm) type = cm[1].toLowerCase();
      }
      const label = PANEL_LABELS[type] || `ℹ️ ${type || 'Info'}`;
      const body = prefixLines(content, '> ');
      return `\n\n> **${label}**\n>\n${body}\n\n`;
    },
  });

  // --- Expand / collapse ---
  td.addRule('cf-expand', {
    filter: (node) => {
      const n = asDom(node);
      return attr(n, 'data-node-type') === 'expand' || hasClass(n, /ak-editor-expand\b|expand-container\b/);
    },
    replacement: (content, node) => {
      const n = asDom(node);
      let title = attr(n, 'data-expand-title') || attr(n, 'data-title') || '';
      if (!title && typeof n.querySelector === 'function') {
        const t = n.querySelector(
          '[data-testid="expand-title"], .ak-editor-expand__title, .expand-control-text'
        );
        if (t) title = (t.textContent || '').trim();
      }
      title = title || 'Details';
      return `\n\n<details>\n<summary>${title}</summary>\n\n${content.trim()}\n\n</details>\n\n`;
    },
  });

  // --- Mentions ---
  td.addRule('cf-mention', {
    filter: (node) => {
      const n = asDom(node);
      return (
        attr(n, 'data-mention-id') != null ||
        attr(n, 'data-node-type') === 'mention' ||
        hasClass(n, /\buser-mention\b|\bmention\b/)
      );
    },
    replacement: (_content, node) => {
      const text = (asDom(node).textContent || '').replace(/^@/, '').trim();
      return text ? `@${text}` : '';
    },
  });

  // --- Status lozenges ---
  td.addRule('cf-status', {
    filter: (node) => {
      const n = asDom(node);
      return attr(n, 'data-node-type') === 'status' || hasClass(n, /\baui-lozenge\b|status-macro|\bstatus-lozenge\b/);
    },
    replacement: (_content, node) => {
      const text = (asDom(node).textContent || '').trim();
      return text ? `\`${text}\`` : '';
    },
  });

  // --- Emoji ---
  td.addRule('cf-emoji', {
    filter: (node) => {
      const n = asDom(node);
      return (
        attr(n, 'data-emoji-short-name') != null ||
        attr(n, 'data-emoji-id') != null ||
        (n.nodeName === 'IMG' && hasClass(n, /\bemoji\b/))
      );
    },
    replacement: (_content, node) => {
      const n = asDom(node);
      return (
        attr(n, 'data-emoji-text') ||
        attr(n, 'alt') ||
        attr(n, 'data-emoji-short-name') ||
        n.textContent ||
        ''
      );
    },
  });

  // --- Strikethrough (GFM `~~text~~`) ---
  // Confluence renders strikethrough as <span style="text-decoration:line-through">,
  // not <s>/<del>; handle both here so the output is consistent double-tilde.
  td.addRule('cf-strikethrough', {
    filter: (node) => {
      const n = asDom(node);
      if (n.nodeName === 'DEL' || n.nodeName === 'S' || n.nodeName === 'STRIKE') return true;
      return /line-through/.test(attr(n, 'style') || '');
    },
    replacement: (content) => {
      const text = content.trim();
      return text ? `~~${text}~~` : content;
    },
  });

  // --- Super/subscript ---
  // Markdown has no native syntax for these, so keep the widely-supported HTML
  // tags (<sup>/<sub> render on GitHub and most viewers). Confluence renders
  // them as real <sup>/<sub> tags; also honour vertical-align styles as a
  // fallback for renderers that use a styled <span>.
  td.addRule('cf-sup', {
    filter: (node) => {
      const n = asDom(node);
      return n.nodeName === 'SUP' || /vertical-align:\s*super/i.test(attr(n, 'style') || '');
    },
    replacement: (content) => {
      const text = content.trim();
      return text ? `<sup>${text}</sup>` : content;
    },
  });
  td.addRule('cf-sub', {
    filter: (node) => {
      const n = asDom(node);
      return n.nodeName === 'SUB' || /vertical-align:\s*sub/i.test(attr(n, 'style') || '');
    },
    replacement: (content) => {
      const text = content.trim();
      return text ? `<sub>${text}</sub>` : content;
    },
  });

  // --- Time / date pills and other unknown inline macros: keep their text ---
  td.addRule('cf-inline-fallback', {
    filter: (node) => {
      const n = asDom(node);
      return attr(n, 'data-node-type') === 'date' || hasClass(n, /\bdate-lozenge\b|\binline-card\b/);
    },
    replacement: (content, node) => (asDom(node).textContent || content || '').trim(),
  });
}
