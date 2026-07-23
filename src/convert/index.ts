// Pure HTML -> Markdown converter. Knows nothing about the browser or
// Confluence's page layout; it only transforms an HTML string or a DOM node.
//
// Works both in Node (tests, via Turndown's bundled DOM) and in the browser
// content script (using the live DOM).

import TurndownService from 'turndown';
import { tables } from 'turndown-plugin-gfm';
import { applyConfluenceRules } from './rules.ts';

/** Build a fresh, fully-configured Turndown instance. */
export function createConverter(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  });

  // GFM tables only. Strikethrough, code blocks and task lists are implemented
  // in rules.ts (the plugin's strikethrough uses a single `~` and misses
  // Confluence's inline-styled spans), so they take precedence.
  td.use([tables]);
  applyConfluenceRules(td);

  return td;
}

const shared = createConverter();

/** Serialize a DOM node to HTML (elements use outerHTML). */
function nodeToHtml(node: TurndownService.Node): string {
  const el = node as unknown as { outerHTML?: string; innerHTML?: string };
  return el.outerHTML ?? el.innerHTML ?? '';
}

/**
 * GFM requires a heading row, so header-less tables get an empty one prepended
 * (matching the column count). Every original row then stays as body data
 * instead of the first row being sacrificed as a header.
 */
function addEmptyHeader(table: string): string {
  const firstRow = table.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/i);
  const cols = firstRow ? (firstRow[0].match(/<td\b/gi) || []).length : 0;
  if (cols === 0) return table;
  const header = `<tr>${'<th></th>'.repeat(cols)}</tr>`;
  return /<tbody\b[^>]*>/i.test(table)
    ? table.replace(/(<tbody\b[^>]*>)/i, `$1${header}`)
    : table.replace(/(<table\b[^>]*>)/i, `$1${header}`);
}

/**
 * Strip Confluence renderer cruft that breaks table conversion:
 *  - <button>s are UI controls (media "open" labels, heading anchors, sort
 *    toggles, expand toggles) — never document text, so drop them all;
 *  - <colgroup> before <tbody> defeats the GFM plugin's heading detection;
 *  - sortable headers embed sorting-icon <figure>s inside <th>;
 *  - sortable tables render a duplicate header-only <table> (sticky header),
 *    which would otherwise appear as a phantom header row;
 *  - header-less tables (all <td>) get an empty header row prepended so every
 *    original row is preserved as data.
 */
function cleanHtml(html: string): string {
  return html
    .replace(/<button\b[^>]*>[\s\S]*?<\/button>/gi, '')
    .replace(/<colgroup\b[^>]*>[\s\S]*?<\/colgroup>/gi, '')
    .replace(/<figure\b[^>]*ak-renderer-tableHeader-sorting-icon[\s\S]*?<\/figure>/gi, '')
    .replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (table) => {
      if (!/<td\b/i.test(table)) return ''; // header-only sticky duplicate
      if (!/<th\b/i.test(table)) return addEmptyHeader(table); // header-less table
      return table;
    });
}

/** Collapse excessive blank lines and trailing whitespace. */
function normalize(md: string): string {
  return md.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+$/gm, '').trim() + '\n';
}

/** Convert an HTML string or DOM node/element to Markdown. */
export function htmlToMarkdown(input: string | TurndownService.Node | null | undefined): string {
  if (input == null) return '';
  const html = typeof input === 'string' ? input : nodeToHtml(input);
  return normalize(shared.turndown(cleanHtml(html)));
}
