# Copy as Markdown for Confluence

Browser extension (Chromium + Firefox) that **copies** a Confluence Cloud page **as Markdown** or **exports it to a `.md` file**.

- Converts the whole page or just the **current selection**
- Handles tables (GFM), code blocks (with language), checkbox task lists, panels/callouts, expands, mentions, status lozenges, emoji, and more
- Images/attachments are kept as **links only** (`![](URL)`); no files are downloaded
- Elements with no 1:1 Markdown equivalent degrade gracefully (panel → blockquote, expand → `<details>`, mention → `@name`)

![The Copy MD button next to Edit in the page header, and the "Export to Markdown" item in the ••• → Export menu](assets/screenshot-copy-and-export.png)

## Usage

- **Copy**: a **`Copy MD`** button injected next to the page's **Edit** button in the header, or the shortcut `Ctrl+Shift+M` (`Cmd+Shift+M` on macOS)
- **Export**: a **`Markdown`** item is added next to the native **Word / PDF** entries under the page's **••• (more actions) → Export** menu. Clicking it downloads a `.md` named after the page title.
- If you have a text selection, only that **selection** is converted; otherwise the whole page is.
- All injected UI is in English.

### Settings (toolbar popup)

Click the extension icon to open its **popup** and toggle:

- **Override Ctrl/Cmd+C** — when on, pressing `Ctrl/Cmd+C` (or context-menu Copy) with a selection inside a Confluence page puts **Markdown** on the clipboard instead of the default. Without a selection, copy behaves normally; editors and inputs are never affected. The setting is stored in extension storage and applies to all open Confluence tabs instantly.

## Development

Written in TypeScript (stable **7.x**, native `tsc`). Sources are `.ts`, and Node 24 runs `.ts` natively, so the tests run as-is. Bundling is handled by esbuild, which strips the types.

```bash
pnpm install
pnpm typecheck   # tsc (TypeScript 7) type check, no emit (noEmit)
pnpm test        # converter unit tests (node:test, native .ts execution)
pnpm build       # esbuild bundle → produces dist/chromium, dist/firefox
pnpm package     # build, then zip each dist into artifacts/ for store upload
```

The extension version is defined once in `package.json` (`version`); `build.mjs`
reads it into each `manifest.json`, so bump it in one place per release.

### Architecture

```
src/
  convert/        # Pure HTML→Markdown converter (browser/Confluence agnostic, unit-tested)
    index.ts      #   Turndown setup + htmlToMarkdown() entry point
    rules.ts      #   Confluence-render-DOM rules (selectors isolated; duck-typed for cross-env)
  content/
    locate.ts        # Locate content root / selection / title (Confluence selectors isolated)
    ui.ts            # "Copy MD" button next to the Edit button (clones it) + toast
    menu.ts          # Inject the "Markdown" item into the native ••• → Export menu (MutationObserver)
    copy-override.ts # Optional Ctrl/Cmd+C override (intercepts the "copy" event)
    inject.ts        # content-script entry point (orchestration + shortcut)
  actions/
    copy.ts       # Clipboard copy
    download.ts   # .md download
  shared/
    settings.ts   # Cross-browser settings persisted in extension storage
  popup/
    popup.html    # Toolbar popup markup (settings)
    popup.ts      # Popup logic (reads/writes settings)
  turndown-plugin-gfm.d.ts  # Ambient declaration for the untyped gfm plugin
assets/logo.svg   # Source-of-truth logo, rasterized to the PNG icons at build time
build.mjs         # esbuild bundle (inject + popup) + per-browser manifest + icons
tsconfig.json     # tsc 7 config (noEmit type check; DOM + Node libs)
```

Core principle: `convert/` is a pure, Confluence-agnostic function (verified by tests), and every selector that depends on the Confluence UI is isolated to just two files — `locate.ts` and `rules.ts`. If Confluence changes its rendered markup, those are the only files to touch.

## Loading in a browser

**Chrome / Edge**
1. `pnpm build`
2. `chrome://extensions` → enable Developer mode → **Load unpacked** → select `dist/chromium`

**Firefox**
1. `pnpm build`
2. `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `dist/firefox/manifest.json`

## Target URLs

Runs on `https://*.atlassian.net/wiki/*` by default. If your organization uses a custom domain, add it to `content_scripts.matches` in `build.mjs` and rebuild.

## Publishing to the stores

Run `pnpm package` to produce upload-ready archives in `artifacts/`:

- `copy-as-markdown-for-confluence-chromium-v<version>.zip` → **Chrome Web Store** (and Edge Add-ons)
- `copy-as-markdown-for-confluence-firefox-v<version>.zip` → **Firefox Add-ons (AMO)**

Before submitting:

- Prepare store listing assets (screenshots, promo tile) — these are not part of
  the build.
- Both stores require a **privacy policy** URL; use [`PRIVACY.md`](PRIVACY.md)
  (publish it at a public URL, e.g. the repository's rendered file).
- **AMO requires source code** when the submission is bundled. Provide this
  repository plus the build steps above (`pnpm install && pnpm build`); the
  Firefox zip is produced from `dist/firefox`.

## Limitations / notes

- Conversion is based on the **rendered DOM**. If a Confluence Cloud UI update changes classes/attributes, some element selectors (`rules.ts`, `locate.ts`) may need adjusting.
- **The Export-menu injection (`menu.ts`) is the most UI-dependent part.** It works by finding the native ••• → Export menu's `Word`/`PDF` rows and cloning/injecting next to them, so if that menu's markup changes the item may not appear. In that case, tune the selectors / label matching (`EXPORT_LABEL_RE`) in `menu.ts`. (The copy button and shortcut are unaffected.)
- Image links point at Confluence attachment URLs, so they may not render outside Confluence when authentication is required (the link is preserved regardless).
- The shortcut is currently fixed to `Ctrl/Cmd+Shift+M` (no in-browser rebinding UI yet).
- Icons are rasterized from `assets/logo.svg` at build time (via `@resvg/resvg-js`). To rebrand, edit that SVG and rebuild.

## Privacy

The extension collects and transmits **nothing** — no page content, clipboard
content, analytics, or telemetry leaves your device, and it makes no network
requests of its own. See [`PRIVACY.md`](PRIVACY.md) for the full policy and a
per-permission rationale.

## License

[MIT](LICENSE). Update the copyright holder in `LICENSE` if you fork or
republish it.
