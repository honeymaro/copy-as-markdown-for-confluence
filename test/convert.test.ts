import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown } from '../src/convert/index.ts';

const md = (html: string): string => htmlToMarkdown(html).trim();

test('headings, emphasis, links, inline code', () => {
  assert.equal(md('<h1>Title</h1>'), '# Title');
  assert.equal(md('<h2>Sub</h2>'), '## Sub');
  assert.equal(md('<p><strong>bold</strong> and <em>italic</em></p>'), '**bold** and *italic*');
  assert.equal(md('<p><a href="https://x.io">link</a></p>'), '[link](https://x.io)');
  assert.equal(md('<p>use <code>x=1</code></p>'), 'use `x=1`');
});

test('unordered and ordered lists', () => {
  const ul = md('<ul><li>a</li><li>b</li></ul>');
  assert.match(ul, /^-\s+a$/m);
  assert.match(ul, /^-\s+b$/m);
  const ol = md('<ol><li>one</li><li>two</li></ol>');
  assert.match(ol, /^1\.\s+one$/m);
  assert.match(ol, /^2\.\s+two$/m);
});

test('list items wrapped in <p> stay tight (single line breaks)', () => {
  const ul = md('<ul class="ak-ul"><li><p>a</p></li><li><p>b</p></li><li><p>c</p></li></ul>');
  assert.doesNotMatch(ul, /\n\n/); // no blank lines between items
  assert.match(ul, /^-\s+a$/m);
  assert.match(ul, /^-\s+b$/m);
  assert.match(ul, /^-\s+c$/m);

  const ol = md('<ol class="ak-ol"><li><p>one</p></li><li><p>two</p></li></ol>');
  assert.doesNotMatch(ol, /\n\n/);
  assert.match(ol, /^1\.\s+one$/m);
  assert.match(ol, /^2\.\s+two$/m);
});

test('nested list under a <p> item indents without blank lines', () => {
  const out = md(
    '<ul><li><p>a</p><ul><li><p>a1</p></li><li><p>a2</p></li></ul></li><li><p>b</p></li></ul>'
  );
  assert.doesNotMatch(out, /\n\n/);
  assert.match(out, /^-\s+a$/m);
  assert.match(out, /^\s+-\s+a1$/m); // indented child
  assert.match(out, /^-\s+b$/m);
});

test('GFM table', () => {
  const html = `<table><thead><tr><th>H1</th><th>H2</th></tr></thead>
    <tbody><tr><td>a</td><td>b</td></tr></tbody></table>`;
  const out = md(html);
  assert.match(out, /\| H1 \| H2 \|/);
  assert.match(out, /\| --- \| --- \|/);
  assert.match(out, /\| a \| b \|/);
});

test('Confluence sortable table (colgroup + sorting icons) → GFM table', () => {
  const html =
    '<table data-testid="renderer-table"><colgroup><col><col></colgroup><tbody>' +
    '<tr>' +
    '<th class="ak-renderer-tableHeader-sortable-column__wrapper"><div class="ak-renderer-tableHeader-sortable-column"><p>Role</p>' +
    '<figure class="ak-renderer-tableHeader-sorting-icon__wrapper"><div role="button" aria-label="sort"></div></figure></div></th>' +
    '<th><div class="ak-renderer-tableHeader-sortable-column"><p>VS Code</p></div></th>' +
    '</tr>' +
    '<tr><td><p>a</p></td><td><p>b</p></td></tr>' +
    '</tbody></table>';
  const out = md(html);
  assert.match(out, /\| Role \| VS Code \|/);
  assert.match(out, /\| --- \| --- \|/);
  assert.match(out, /\| a \| b \|/);
  assert.doesNotMatch(out, /<table|<th|colgroup|figure/i);
});

test('header-less table (all <td>) keeps every row as data under an empty header', () => {
  const html =
    '<table data-testid="renderer-table"><tbody>' +
    '<tr><td><p>Key</p></td><td><p>Value</p></td></tr>' +
    '<tr><td><p>k1</p></td><td><p>v1</p></td></tr>' +
    '<tr><td><p>k2</p></td><td><p>v2</p></td></tr>' +
    '</tbody></table>';
  const out = md(html);
  assert.doesNotMatch(out, /<table|<td/i);
  // Every original row is preserved as body data.
  assert.match(out, /\| Key \| Value \|/);
  assert.match(out, /\| k1 \| v1 \|/);
  assert.match(out, /\| k2 \| v2 \|/);
  // An empty header row sits directly above the delimiter.
  const lines = out.trim().split('\n');
  const sep = lines.findIndex((l) => /^\|\s*---/.test(l));
  assert.ok(sep >= 1, 'delimiter row exists');
  assert.match(lines[sep - 1], /^\|(\s*\|)+$/); // header row has only empty cells
});

test('header-only sticky-header table (no <td>) is dropped', () => {
  const html =
    '<table data-testid="renderer-table"><colgroup></colgroup><tbody>' +
    '<tr><th><p>Role</p></th><th><p>Name</p></th></tr>' +
    '</tbody></table>';
  assert.equal(md(html), '');
});

test('code block with language', () => {
  const html = '<pre data-language="python">print(1)\nprint(2)</pre>';
  assert.equal(md(html), '```python\nprint(1)\nprint(2)\n```');
});

test('code block language from class fallback', () => {
  const html = '<pre class="language-js">const a = 1;</pre>';
  assert.equal(md(html), '```js\nconst a = 1;\n```');
});

test('code block without language', () => {
  const html = '<pre>plain code</pre>';
  assert.equal(md(html), '```\nplain code\n```');
});

test('task list checked and unchecked', () => {
  const html =
    '<div>' +
    '<div data-task-local-id="1" data-task-state="DONE">done item</div>' +
    '<div data-task-local-id="2" data-task-state="TODO">todo item</div>' +
    '</div>';
  const out = md(html);
  assert.match(out, /- \[x\] done item/);
  assert.match(out, /- \[ \] todo item/);
});

test('info panel becomes a labelled blockquote', () => {
  const html = '<div data-panel-type="info"><p>heads up</p></div>';
  const out = md(html);
  assert.match(out, /> \*\*ℹ️ Info\*\*/);
  assert.match(out, /> heads up/);
});

test('warning panel label', () => {
  const html = '<div data-panel-type="warning"><p>careful</p></div>';
  assert.match(md(html), /> \*\*⚠️ Warning\*\*/);
});

test('expand becomes details/summary', () => {
  const html = '<div data-node-type="expand" data-expand-title="More"><p>hidden text</p></div>';
  const out = md(html);
  assert.match(out, /<details>/);
  assert.match(out, /<summary>More<\/summary>/);
  assert.match(out, /hidden text/);
  assert.match(out, /<\/details>/);
});

test('mention becomes @name', () => {
  const html = '<p>hi <span data-mention-id="abc">@Jane Doe</span></p>';
  assert.equal(md(html), 'hi @Jane Doe');
});

test('status lozenge becomes inline code', () => {
  const html = '<p><span data-node-type="status">In Progress</span></p>';
  assert.equal(md(html), '`In Progress`');
});

test('emoji uses unicode text when available', () => {
  const html = '<p>ok <span data-emoji-short-name=":smile:" data-emoji-text="😄">:smile:</span></p>';
  assert.equal(md(html), 'ok 😄');
});

test('strikethrough via inline style (Confluence renderer)', () => {
  assert.equal(md('<p><span style="text-decoration:line-through">gone</span></p>'), '~~gone~~');
  assert.equal(md('<p><span style="text-decoration-line: line-through">x</span></p>'), '~~x~~');
});

test('strikethrough via <s>/<del> (GFM plugin)', () => {
  assert.equal(md('<p><del>a</del></p>'), '~~a~~');
  assert.equal(md('<p><s>b</s></p>'), '~~b~~');
});

test('empty strikethrough span is not wrapped', () => {
  assert.equal(md('<p>x<span style="text-decoration:line-through"> </span>y</p>'), 'x y');
});

test('superscript and subscript keep HTML tags', () => {
  assert.equal(md('<p>E=mc<sup>2</sup></p>'), 'E=mc<sup>2</sup>');
  assert.equal(md('<p>H<sub>2</sub>O</p>'), 'H<sub>2</sub>O');
  // styled-span fallback
  assert.equal(md('<p>x<span style="vertical-align: super">n</span></p>'), 'x<sup>n</sup>');
  assert.equal(md('<p>x<span style="vertical-align: sub">i</span></p>'), 'x<sub>i</sub>');
});

test('empty super/subscript is not wrapped', () => {
  assert.equal(md('<p>a<sup> </sup>b</p>'), 'a b');
});

test('image becomes a markdown link (links only)', () => {
  const html = '<p><img src="https://x.io/a.png" alt="diagram"></p>';
  assert.equal(md(html), '![diagram](https://x.io/a.png)');
});

test('media card visually-hidden "open" button is not copied', () => {
  const html =
    '<div data-node-type="media">' +
    '<span class="visually-hidden"><button intl="[object Object]" type="button">Open image-1.png</button></span>' +
    '<img src="https://cdn.example/x" alt="image-1.png">' +
    '</div>';
  const out = md(html);
  assert.match(out, /!\[image-1\.png\]\(https:\/\/cdn\.example\/x\)/);
  assert.doesNotMatch(out, /Open/);
});

test('unknown macro keeps its text content', () => {
  const html = '<div class="some-unknown-macro"><p>important value</p></div>';
  assert.match(md(html), /important value/);
});

test('excessive blank lines are collapsed', () => {
  const html = '<p>a</p><p></p><p></p><p>b</p>';
  const out = md(html);
  assert.doesNotMatch(out, /\n\n\n/);
});
