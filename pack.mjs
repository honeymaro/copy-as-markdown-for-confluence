// Packages dist/chromium and dist/firefox into store-ready zip files under
// artifacts/. Pure Node (zlib) — no external dependencies — so the zip is a
// standard DEFLATE archive that the Chrome Web Store and AMO accept.
//
// Run after `node build.mjs` (the `package` npm script chains both).

import { readdir, readFile, writeFile, mkdir, stat, rm } from 'node:fs/promises';
import zlib from 'node:zlib';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const PKG = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const OUT = path.join(ROOT, 'artifacts');

/** Recursively list files under `dir`, returned as paths relative to `dir`. */
async function walk(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walk(full, base)));
    } else {
      out.push(path.relative(base, full).split(path.sep).join('/'));
    }
  }
  return out.sort();
}

// --- Minimal ZIP writer (store DEFLATE entries) ---

/** Convert a JS Date to DOS date/time (used by the zip format). */
function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2));
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

async function zipDir(srcDir, zipPath) {
  const names = await walk(srcDir);
  const { time, date } = dosDateTime(new Date());

  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const name of names) {
    const raw = await readFile(path.join(srcDir, name));
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const crc = zlib.crc32(raw) >>> 0;
    const nameBuf = Buffer.from(name, 'utf8');

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // flags: UTF-8 filenames
    local.writeUInt16LE(8, 8); // method: deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra length
    locals.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8); // flags: UTF-8
    central.writeUInt16LE(8, 10); // method
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42); // local header offset
    centrals.push(Buffer.concat([central, nameBuf]));

    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(names.length, 8); // entries this disk
  eocd.writeUInt16LE(names.length, 10); // total entries
  eocd.writeUInt32LE(centralBuf.length, 12); // central dir size
  eocd.writeUInt32LE(offset, 16); // central dir offset

  await writeFile(zipPath, Buffer.concat([...locals, centralBuf, eocd]));
  const size = (await stat(zipPath)).size;
  return { zipPath, files: names.length, size };
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const results = [];
for (const target of ['chromium', 'firefox']) {
  const src = path.join(ROOT, 'dist', target);
  const zipPath = path.join(OUT, `copy-as-markdown-for-confluence-${target}-v${PKG.version}.zip`);
  results.push(await zipDir(src, zipPath));
}

console.log('Packaged:');
for (const r of results) {
  console.log(`  ${path.relative(ROOT, r.zipPath)}  (${r.files} files, ${(r.size / 1024).toFixed(1)} KB)`);
}
