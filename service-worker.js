/* ==========================================================================
   DHA Estate Studio - service-worker.js
   Makes the studio work with no connection after it has been opened once.

   How it works
   - install:  downloads every file the studio needs into one cache named
               "dha-estate-studio-v<VERSION>". If any file fails, nothing is
               kept and the previous version keeps running.
   - activate: deletes caches of older versions. It never touches IndexedDB or
               localStorage, so saved properties, images, maps and designs stay.
   - fetch:    serves files from that cache first (fast, and every file comes
               from the same version). Requests to other websites are not
               touched here; the page's Content-Security-Policy blocks them.
   - A new version waits until the person chooses "Reload to update", so a
     design being edited is never replaced under them.

   To publish a change:  edit the files, then change VERSION below AND
   DHA.VERSION in js/settings.js to the same number.
   Which files are cached: everything linked from index.html (scripts, styles,
   icons, manifest), every file referenced by url() in those styles, and the
   icons listed in manifest.json, plus the fixed list EXTRA below.

   Development switch: when registered as service-worker.js?mode=dev the worker
   asks the server for the newest file first and uses the cache only when the
   server cannot be reached (Settings > Offline and install).
   ========================================================================== */
'use strict';

const VERSION = '1.0.0';
const PREFIX = 'dha-estate-studio-';
const CACHE = PREFIX + 'v' + VERSION;
const SCOPE = self.registration.scope;
const DEV = new URL(self.location.href).searchParams.get('mode') === 'dev';
const META_URL = new URL('__dha-cache-info.json', SCOPE).href;
const INDEX_URL = new URL('index.html', SCOPE).href;

/* Files that nothing in index.html points at directly (loaded by pdf.js on demand). */
const EXTRA = [
  'libraries/pdfjs/pdf.min.mjs',
  'libraries/pdfjs/pdf.worker.min.mjs',
  'libraries/pdfjs/wasm/jbig2.wasm',
  'libraries/pdfjs/wasm/jbig2_nowasm_fallback.js',
  'libraries/pdfjs/wasm/openjpeg.wasm',
  'libraries/pdfjs/wasm/openjpeg_nowasm_fallback.js',
  'libraries/pdfjs/wasm/qcms_bg.wasm',
  'libraries/pdfjs/standard_fonts/FoxitDingbats.pfb',
  'libraries/pdfjs/standard_fonts/FoxitFixed.pfb',
  'libraries/pdfjs/standard_fonts/FoxitFixedBold.pfb',
  'libraries/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb',
  'libraries/pdfjs/standard_fonts/FoxitFixedItalic.pfb',
  'libraries/pdfjs/standard_fonts/FoxitSerif.pfb',
  'libraries/pdfjs/standard_fonts/FoxitSerifBold.pfb',
  'libraries/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb',
  'libraries/pdfjs/standard_fonts/FoxitSerifItalic.pfb',
  'libraries/pdfjs/standard_fonts/FoxitSymbol.pfb',
  'libraries/pdfjs/standard_fonts/LiberationSans-Bold.ttf',
  'libraries/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf',
  'libraries/pdfjs/standard_fonts/LiberationSans-Italic.ttf',
  'libraries/pdfjs/standard_fonts/LiberationSans-Regular.ttf'
];

function abs(path, base) { return new URL(path, base || SCOPE).href; }
function sameScope(href) { return href.indexOf(SCOPE) === 0; }

async function getText(url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (!res.ok) { throw new Error('HTTP ' + res.status + ' for ' + url); }
  return res.text();
}

/* Work out the complete list of files to keep. */
async function listFiles() {
  const found = new Set();
  const add = function (href) {
    const u = new URL(href);
    u.hash = '';
    if (sameScope(u.href)) { found.add(u.href); }
  };

  const html = await getText(INDEX_URL);
  add(INDEX_URL);
  const css = [];
  const tag = /<(?:script|link)\b[^>]*>/gi;
  let m;
  while ((m = tag.exec(html))) {
    const t = m[0];
    const ref = /\b(?:src|href)\s*=\s*"([^"#]+)"/i.exec(t);
    if (!ref || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref[1])) { continue; }
    const href = abs(ref[1], INDEX_URL);
    add(href);
    if (/\.css(?:\?|$)/i.test(ref[1])) { css.push(href); }
  }

  for (const sheet of css) {
    const text = await getText(sheet);
    const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi;
    let u;
    while ((u = re.exec(text))) {
      if (/^(?:data:|#|[a-z][a-z0-9+.-]*:|\/\/)/i.test(u[2])) { continue; }
      add(abs(u[2], sheet));
    }
  }

  const manifestHref = abs('manifest.json');
  const manifest = JSON.parse(await getText(manifestHref));
  (manifest.icons || []).forEach(function (i) { add(abs(i.src, manifestHref)); });
  ((manifest.shortcuts || [])).forEach(function (s) {
    (s.icons || []).forEach(function (i) { add(abs(i.src, manifestHref)); });
  });

  EXTRA.forEach(function (p) { add(abs(p)); });
  return Array.from(found).sort();
}

async function precache() {
  const files = await listFiles();
  const cache = await caches.open(CACHE);
  try {
    // A few at a time, so a slow server is not flooded
    for (let i = 0; i < files.length; i += 8) {
      await Promise.all(files.slice(i, i + 8).map(async function (href) {
        const res = await fetch(new Request(href, { cache: 'reload' }));
        if (!res.ok) { throw new Error('HTTP ' + res.status + ' for ' + href); }
        await cache.put(href, res.clone());
        if (href === INDEX_URL) { await cache.put(SCOPE, res); }
      }));
    }
    await cache.put(META_URL, new Response(JSON.stringify({
      version: VERSION, mode: DEV ? 'dev' : 'normal', savedAt: Date.now(), files: files.length, scope: SCOPE
    }), { headers: { 'Content-Type': 'application/json' } }));
  } catch (err) {
    await caches.delete(CACHE);      // never keep a half-filled cache
    throw err;
  }
}

self.addEventListener('install', function (event) {
  event.waitUntil(precache());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    const names = await caches.keys();
    await Promise.all(names.filter(function (n) { return n.indexOf(PREFIX) === 0 && n !== CACHE; })
      .map(function (n) { return caches.delete(n); }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (event) {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') { self.skipWaiting(); }
  else if (data.type === 'GET_INFO' && event.ports && event.ports[0]) {
    event.waitUntil((async function () {
      let info = { version: VERSION, mode: DEV ? 'dev' : 'normal', cache: CACHE, files: 0, savedAt: 0 };
      try {
        const cache = await caches.open(CACHE);
        const meta = await cache.match(META_URL);
        if (meta) { const j = await meta.json(); info.files = j.files; info.savedAt = j.savedAt; }
      } catch (e) { /* report what we have */ }
      event.ports[0].postMessage(info);
    })());
  }
});

function isAppPage(url) {
  const p = url.pathname;
  const scopePath = new URL(SCOPE).pathname;
  return p === scopePath || p === scopePath + 'index.html';
}

async function fromCache(request, url) {
  const cache = await caches.open(CACHE);
  if (request.mode === 'navigate' && isAppPage(url)) { return cache.match(INDEX_URL); }
  const hit = await cache.match(request.url);
  if (hit) { return hit; }
  // Same file with a different query string (for example ?v=2)
  return cache.match(request.url, { ignoreSearch: true });
}

async function handle(request, url) {
  if (DEV) {
    try {
      const res = await fetch(request, { cache: 'no-cache' });
      if (res && res.ok && request.method === 'GET') {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) { return c.put(request.mode === 'navigate' && isAppPage(url) ? INDEX_URL : request.url, copy); }).catch(function () {});
      }
      return res;
    } catch (err) {
      const hit = await fromCache(request, url);
      if (hit) { return hit; }
      throw err;
    }
  }
  const hit = await fromCache(request, url);
  if (hit) { return hit; }
  return fetch(request);            // not part of the studio: ask the server, keep nothing
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') { return; }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !sameScope(url.href)) { return; }
  if (url.pathname.endsWith('/service-worker.js')) { return; }
  event.respondWith(handle(request, url));
});
