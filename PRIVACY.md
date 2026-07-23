# Privacy Policy — Copy as Markdown for Confluence

_Last updated: 2026-07-13_

**Copy as Markdown for Confluence** is a browser extension that converts the Confluence
Cloud page you are viewing into Markdown, either onto your clipboard or as a
downloaded `.md` file. Your privacy is simple to describe because the extension
does very little:

## What the extension does NOT do

- It does **not** collect, transmit, or sell any personal data.
- It does **not** send page content, clipboard content, or any analytics/telemetry
  to the developer or to any third party.
- It contains **no** tracking, advertising, or remote code. All logic runs
  locally in your browser.
- It does **not** make any network requests of its own. Image links in the
  generated Markdown point at the original Confluence attachment URLs; the
  extension never downloads or uploads those files.

## Data the extension handles (locally only)

- **Page content**: When you click "Copy MD", use the shortcut, or the Export
  menu item, the extension reads the currently rendered Confluence page (or your
  current text selection) in order to convert it to Markdown. This happens
  entirely on your device. The result is placed on your clipboard or saved as a
  file that you choose to download. It is never stored or sent anywhere by the
  extension.
- **One setting**: A single on/off preference — "Override Ctrl/Cmd+C" — is saved
  using the browser's extension storage so it persists between sessions. It
  stays on your device (and, only if you have browser sync enabled, syncs
  through your own browser account under your control). No one else can read it.

## Permissions and why they are needed

- **`storage`** — to remember the single toggle setting described above.
- **`clipboardWrite`** — to place the converted Markdown on your clipboard when
  you copy.
- **Host access to `https://*.atlassian.net/wiki/*`** — so the extension can run
  on Confluence Cloud pages to read and convert their content. It runs on no
  other sites.

## Changes

If this policy ever changes, the updated version will be published in the
extension's repository alongside a new "Last updated" date.

## Contact

Questions about this policy can be directed to the developer at
**honeymaro@live.co.kr**.
