# Open Source Credits

Versions and licences below were read from the npm registry and from the
licence files shipped in each package on 5 November 2026. I did not browse the
GitHub repositories themselves, so repository URLs are the packages' declared
homes and have not been opened.

## Integrated in Stage 1 (code or files are in this project)

| Project | Version | Developer | Licence | Purpose | What is included |
|---|---|---|---|---|---|
| Inter (via `@fontsource/inter`) | 5.3.0 | Rasmus Andersson; packaged by Fontsource | SIL OFL 1.1 | Interface typography | Latin woff2 weights 400, 500, 600, 700 in `assets/fonts/`; licence in `assets/fonts/LICENSE-Inter.txt` |
| Playfair Display (via `@fontsource/playfair-display`) | 5.3.0 | Claus Eggers Sørensen; packaged by Fontsource | SIL OFL 1.1 | Display headings | Latin woff2 weights 600, 700; licence in `assets/fonts/LICENSE-PlayfairDisplay.txt` |
| Lucide (via `lucide-static`) | 1.68.0 | Lucide Contributors | ISC (some icons derive from Feather, MIT) | Navigation and UI icons | SVG icon paths inlined in `js/icons.js`; licence in `libraries/lucide/LICENSE.txt` |

## Integrated in Stage 4

| Project | Version | Developer | Licence | Purpose | What is included |
|---|---|---|---|---|---|
| pdf.js (`pdfjs-dist`) | 6.5.438 | Mozilla and contributors | Apache-2.0 | Reading PDF maps: thumbnails and previews | Legacy build `pdf.min.mjs` and `pdf.worker.min.mjs`, the WebAssembly image decoders (`wasm/`) and the standard fonts (`standard_fonts/`), copied unmodified into `libraries/pdfjs/`; licence in `libraries/pdfjs/LICENSE` |

How it was verified (5 to 7 November 2026): the legacy build was chosen because it works in
the widest range of Chrome and Edge versions. It loads only when a PDF is opened, from local
files, under the app's Content-Security-Policy, with no network request. It was tested with a
raster PDF, a vector PDF, a 3-page PDF, a password-protected PDF and a corrupt PDF.
Compatibility note: the policy needs `'wasm-unsafe-eval'` so that pdf.js can run its
WebAssembly decoders; the page still forbids `eval`, remote scripts and remote connections.
Character maps (`cmaps/`) are not bundled, so PDFs that rely on non-embedded Chinese, Japanese
or Korean fonts may show blank text. Pakistani map PDFs normally embed their fonts.

Icons added in Stage 4 (trash, pencil, eye, folder, plus, file, chevrons, image) come from the
same Lucide package as before.

Repository homes: https://github.com/rsms/inter · https://github.com/clauseggers/Playfair ·
https://github.com/fontsource/fontsource · https://github.com/lucide-icons/lucide · https://github.com/mozilla/pdf.js

Stage 6 (image management) adds no library. Cropping, rotation, filters, overlays and masks are
written with the browser's own Canvas 2D API, so Cropper.js is not needed. Five icons were added
from the same Lucide package (rotate left and right, flip across and upside down, star).

## Integrated in Stage 7

| Project | Version | Developer | Licence | Purpose | What is included |
|---|---|---|---|---|---|
| Montserrat (via `@fontsource/montserrat`) | 5.3.0 | The Montserrat Project Authors (Julieta Ulanovsky and contributors); packaged by Fontsource | SIL OFL 1.1 | Headlines and numbers in the modern advertisement styles | Latin woff2 weights 500, 700, 800; licence in `assets/fonts/LICENSE-Montserrat.txt` |
| Cormorant Garamond (via `@fontsource/cormorant-garamond`) | 5.3.0 | The Cormorant Project Authors (Christian Thalmann, Catharsis Fonts); packaged by Fontsource | SIL OFL 1.1 | Elegant serif headings in the luxury and dark styles | Latin woff2 weights 600, 700 and 600 italic; licence in `assets/fonts/LICENSE-CormorantGaramond.txt` |

Both fonts were downloaded as npm packages, their licence files were copied unmodified, and the
font files are loaded from `assets/fonts/` only (no CDN). No new code library was added in Stage 7:
the scene engine, text fitting, gradients, glass blur and layouts are written with the browser's own
Canvas 2D API. Repository homes: https://github.com/JulietaUla/Montserrat ·
https://github.com/CatharsisFonts/Cormorant (declared in the font licence files, not opened).

Stage 8 (intelligent layout engine) adds no library or font. It is plain JavaScript rules; no model and no network call.

Stage 9 (three variations) adds no library or font either. It reuses the Stage 7 styles and the Stage 8 rules.

## Stage 10 (Design Editor)
No new library and no new font. Before writing the editor, Fabric.js (MIT) and Konva (MIT) were considered
as canvas-editing libraries. They were **not** adopted: the editor edits the same scene layers the
templates already draw with the project's own Canvas renderer (`js/scene.js`), so a second object model
would have meant converting every design back and forth, and each library would have added several
hundred kilobytes for features (animation, event system, serialisation formats) the editor does not use.
The editor logic is plain JavaScript in `js/editor-core.js`.

Icons added in Stage 10 (type, square, circle, eye-off, lock, lock-open, arrows, chevrons, undo-2, redo-2,
zoom-in, zoom-out, maximize, save, hexagon and the align icons) were copied from the same
`lucide-static` 1.68.0 package (ISC) into `js/icons.js`, 26 icons in total.

## Stage 11 (Export)
No new library, font or icon file. PNG and JPG are produced by the browser's own canvas encoder. The PDF writer
(`js/export-core.js`) is the project's own code: a PDF that holds one picture per page needs only a catalog, a page,
a content stream and an image object, so a PDF library (jsPDF, pdf-lib) was considered and **not** adopted; it would
have added a dependency for a few dozen lines of output. The writer's files are checked in the tests with poppler
(`pdfinfo`, `pdftoppm`), `qpdf --check` and `pypdf` (BSD-3-Clause), which are test tools only and are not shipped.
Lossless PDFs use the browser's built-in `CompressionStream`. Two icons (download, info) were already in `js/icons.js`.

## Stage 12 (Inventory and history)
No new library, font or icon file. Search, filtering, sorting and the history screen are the project's own code
(`js/lists-core.js`, `js/history.js`); a search library (Fuse.js, Lunr) was considered and not adopted because the
rule needed is simple (every typed word appears) and works offline with no dependency. The icons used (eye,
rotate-cw, history, chevrons) were already in `js/icons.js`.

## Stage 13 (Branding and backup)
No new library, font or icon file. The ZIP writer and reader, the CRC-32 and the backup layout
(`js/backup-core.js`) are the project's own code: a stored (uncompressed) ZIP needs only local headers, a central
directory and an end record, so JSZip, fflate and zip.js were considered and **not** adopted, and nothing was added
to ship. The files are checked in the tests with Python's `zipfile` (PSF licence) and Info-ZIP `unzip`, which are
test tools only and are not shipped. Logo handling uses the browser's own `createImageBitmap`, canvas and Web Crypto
(SHA-256 names the stored logo). The four fonts used for the estate name are the ones already bundled. Icons used
(palette, archive, upload, rotate-ccw, trash-2, circle-check, circle-alert) were already in `js/icons.js`. No official
DHA logo or any third-party mark is included: the only logo is the one you upload.

## Stage 14 (PWA and offline use)
No new library or font. `service-worker.js`, `manifest.json` and `js/pwa.js` are the project's own code using the
browser's built-in Service Worker, Cache Storage and Web App Manifest APIs; Workbox was considered and **not** adopted
because the cache rules needed here (versioned precache, cache-first, user-approved update) fit in about 200 lines
and a library would have added a dependency and a build step. The app icons (`assets/icons/`) were drawn for this project
from the bundled Playfair Display font (SIL OFL 1.1); they contain no DHA or third-party mark. Playwright and
Chromium were used for testing only and are not shipped.

## Candidates for later stages (not integrated, not tested)

Registry metadata only. Each one still needs source review, browser testing and
an offline bundle check before it is added.

| Project | Registry version | Licence | Planned purpose |
|---|---|---|---|
| Fabric.js | 7.4.0 | MIT | Design editor (Stage 10), if it beats a custom Canvas editor |
| Konva | 10.9.1 | MIT | Alternative editor engine (Stage 10) |
| Cropper.js | 2.3.1 | MIT | Not needed: Stages 5 and 6 use the Canvas API directly |
| jsPDF | 4.2.1 | MIT | PDF export (Stage 11) |

Only libraries that provide real value will be added. This file will be updated
as each one is actually integrated.
