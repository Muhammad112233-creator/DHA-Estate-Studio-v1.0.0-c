/* ==========================================================================
   DHA Estate Studio - maps-core.js
   Everything about a map FILE, with no storage and no screen:

   1. Pure logic (testable in Node): file-type detection from the first bytes,
      image size from the file header, size limits, names, phase labels.
   2. Browser processing: decoding images, rendering PDF pages with the bundled
      pdf.js, building thumbnails.

   Rules:
   - The file's real type is decided by its content, never by its extension.
   - Size limits are checked from the header BEFORE decoding, so a huge image
     is refused politely instead of freezing or crashing the tab.
   - Nothing here invents map geometry; this stage only stores and shows files.
   - pdf.js is loaded only when a PDF is actually used, from libraries/pdfjs.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var M = {};

  /* ---------------- Limits ---------------- */
  M.MAX_BYTES = 150 * 1024 * 1024;         // one file
  M.MAX_PIXELS = 80 * 1000 * 1000;         // decoded image area (about 9000 x 9000)
  M.THUMB_MAX = 480;                        // longest side of a library thumbnail
  M.PREVIEW_MAX = 2400;                     // longest side of a PDF preview render
  M.ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp';
  M.TYPES = {
    png: { kind: 'image', mime: 'image/png', label: 'PNG' },
    jpeg: { kind: 'image', mime: 'image/jpeg', label: 'JPG' },
    webp: { kind: 'image', mime: 'image/webp', label: 'WEBP' },
    pdf: { kind: 'pdf', mime: 'application/pdf', label: 'PDF' }
  };

  /* ---------------- Phases ---------------- */
  M.PHASES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  M.phaseLabel = function (phase) {
    if (phase === 'other') { return 'Other area'; }
    if (M.PHASES.indexOf(phase) > -1) { return 'Phase ' + phase; }
    return 'Phase not set';
  };
  M.cleanPhase = function (phase) {
    phase = String(phase == null ? '' : phase).trim().toLowerCase();
    return phase === 'other' || M.PHASES.indexOf(phase) > -1 ? phase : '';
  };

  /* ---------------- Names ---------------- */
  M.cleanName = function (s, max) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 120);
  };
  /* "DHA_Phase-6 map (final).PNG" -> "DHA Phase 6 map (final)" */
  M.nameFromFile = function (fileName) {
    var base = String(fileName || '').replace(/^.*[\\/]/, '').replace(/\.[A-Za-z0-9]{1,5}$/, '');
    base = M.cleanName(base.replace(/[_]+/g, ' ').replace(/-{2,}/g, ' '));
    return base || 'Untitled map';
  };

  /* ---------------- File type from the first bytes ---------------- */
  function ascii(b, at, text) {
    for (var i = 0; i < text.length; i++) { if (b[at + i] !== text.charCodeAt(i)) { return false; } }
    return true;
  }

  /* Returns 'png' | 'jpeg' | 'webp' | 'pdf' | 'gif' | 'unknown' | 'empty'.
     `bytes` is a Uint8Array holding at least the first 1024 bytes of the file. */
  M.sniff = function (bytes) {
    if (!bytes || !bytes.length) { return 'empty'; }
    if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 'PNG') && bytes[4] === 0x0d && bytes[5] === 0x0a) { return 'png'; }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) { return 'jpeg'; }
    if (bytes.length >= 12 && ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) { return 'webp'; }
    if (ascii(bytes, 0, 'GIF8')) { return 'gif'; }
    // A PDF may have a few junk bytes before the header; the spec allows it within the first 1024
    var limit = Math.min(bytes.length - 4, 1024);
    for (var i = 0; i <= limit; i++) { if (ascii(bytes, i, '%PDF-')) { return 'pdf'; } }
    return 'unknown';
  };

  /* ---------------- Image size from the header (no decoding) ----------------
     Returns { width, height } or null when the header cannot be read.
     For JPEG and WEBP `bytes` should be the whole file, or at least its first
     few hundred kilobytes (JPEG headers can sit after large metadata). */
  function u32be(b, i) { return ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; }
  function u16be(b, i) { return (b[i] << 8) | b[i + 1]; }
  function u16le(b, i) { return b[i] | (b[i + 1] << 8); }
  function u24le(b, i) { return b[i] | (b[i + 1] << 8) | (b[i + 2] << 16); }

  M.imageSize = function (bytes, type) {
    try {
      if (type === 'png') {
        if (bytes.length >= 24 && ascii(bytes, 12, 'IHDR')) { return { width: u32be(bytes, 16), height: u32be(bytes, 20) }; }
        return null;
      }
      if (type === 'jpeg') {
        var i = 2;
        while (i + 9 < bytes.length) {
          if (bytes[i] !== 0xff) { i++; continue; }
          var m = bytes[i + 1];
          if (m === 0xff) { i++; continue; }                          // fill byte
          if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }   // no length
          var len = u16be(bytes, i + 2);
          // Start-of-frame markers carry the size (not DHT 0xC4, JPG 0xC8, DAC 0xCC)
          if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
            return { height: u16be(bytes, i + 5), width: u16be(bytes, i + 7) };
          }
          if (len < 2) { return null; }
          i += 2 + len;
        }
        return null;
      }
      if (type === 'webp') {
        if (bytes.length >= 30 && ascii(bytes, 12, 'VP8X')) { return { width: u24le(bytes, 24) + 1, height: u24le(bytes, 27) + 1 }; }
        if (bytes.length >= 30 && ascii(bytes, 12, 'VP8L') && bytes[20] === 0x2f) {
          var b0 = bytes[21], b1 = bytes[22], b2 = bytes[23], b3 = bytes[24];
          return { width: 1 + (((b1 & 0x3f) << 8) | b0), height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) };
        }
        if (bytes.length >= 30 && ascii(bytes, 12, 'VP8 ')) {
          return { width: u16le(bytes, 26) & 0x3fff, height: u16le(bytes, 28) & 0x3fff };
        }
        return null;
      }
    } catch (e) { /* fall through */ }
    return null;
  };

  /* ---------------- Checking a file before it is stored ----------------
     `info` = { size, head } where head is a Uint8Array of the first bytes.
     Returns { ok:true, type, kind, dims } or { ok:false, code, message }. */
  function bad(code, message) { return { ok: false, code: code, message: message }; }

  M.inspect = function (info) {
    var size = info.size || 0;
    if (!size) { return bad('empty', 'This file is empty.'); }
    if (size > M.MAX_BYTES) {
      return bad('too-big', 'This file is ' + fmtMB(size) + '. The limit is ' + fmtMB(M.MAX_BYTES) + ' per map. Export a smaller copy and try again.');
    }
    var type = M.sniff(info.head);
    if (type === 'gif') { return bad('type', 'GIF files are not supported. Use a PDF, PNG, JPG or WEBP map.'); }
    if (type === 'unknown' || type === 'empty') {
      return bad('type', 'This is not a PDF, PNG, JPG or WEBP file, even if its name says so. It was not added.');
    }
    var meta = M.TYPES[type];
    var dims = null;
    if (meta.kind === 'image') {
      dims = M.imageSize(info.head, type);
      if (dims) {
        if (!dims.width || !dims.height) { return bad('corrupt', 'This image reports a size of zero, so it cannot be used.'); }
        if (dims.width * dims.height > M.MAX_PIXELS) {
          return bad('too-large', 'This image is ' + dims.width + ' x ' + dims.height + ' pixels (' + Math.round(dims.width * dims.height / 1e6) +
            ' megapixels). The limit is ' + Math.round(M.MAX_PIXELS / 1e6) + ' megapixels. Export it at a smaller size and try again.');
        }
      }
    }
    return { ok: true, type: type, kind: meta.kind, mime: meta.mime, label: meta.label, dims: dims };
  };

  function fmtMB(n) { return (Math.round(n / 1048576 * 10) / 10) + ' MB'; }

  /* How many bytes of a file to read for type and size checks. A JPEG header
     can sit behind large metadata, so allow generously. */
  M.HEAD_BYTES = 262144;


  /* ---------------- Blocks and regions (pure) ----------------
     A block is free text so it always matches the dealer's own maps. For
     matching only, "Block B", "block b" and "b" are the same block. */
  M.blockKey = function (s) {
    var v = M.cleanName(s, 30).replace(/^block\b[\s\-:._]*/i, '').trim();
    return v.toUpperCase();
  };
  /* "b" -> "Block B", "Block 7-A" -> "Block 7-A" (display only) */
  M.blockLabel = function (s) {
    var k = M.blockKey(s);
    return k ? 'Block ' + k : '';
  };
  M.suggestRegionName = function (phase, block) {
    var parts = [];
    if (M.cleanPhase(phase) && phase !== 'other') { parts.push('DHA Phase ' + phase); }
    else if (phase === 'other') { parts.push('DHA extension'); }
    var b = M.blockLabel(block);
    if (b) { parts.push(b); }
    return parts.join(' – ');
  };

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  M.clamp01 = function (v) { return Math.min(1, Math.max(0, num(v, 0))); };

  /* A rectangle in fractions (0 to 1) of the whole page, so it stays correct if the
     map file is later replaced with a sharper copy. Returns null if unusable. */
  M.MIN_RECT = 0.002;
  M.normalizeRect = function (r) {
    if (!r || typeof r !== 'object') { return null; }
    var x = M.clamp01(r.x), y = M.clamp01(r.y);
    var w = Math.min(1 - x, num(r.w, 0)), h = Math.min(1 - y, num(r.h, 0));
    if (!(w >= M.MIN_RECT) || !(h >= M.MIN_RECT)) { return null; }
    var round = function (n) { return Math.round(n * 1e6) / 1e6; };
    return { x: round(x), y: round(y), w: round(w), h: round(h) };
  };
  M.rectFromPoints = function (ax, ay, bx, by) {
    var x1 = M.clamp01(Math.min(ax, bx)), y1 = M.clamp01(Math.min(ay, by));
    var x2 = M.clamp01(Math.max(ax, bx)), y2 = M.clamp01(Math.max(ay, by));
    return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  };
  /* The rectangle in whole pixels of a width x height image. */
  M.regionPixels = function (rect, width, height) {
    var x = Math.min(width - 1, Math.max(0, Math.round(rect.x * width)));
    var y = Math.min(height - 1, Math.max(0, Math.round(rect.y * height)));
    var w = Math.max(1, Math.min(width - x, Math.round(rect.w * width)));
    var h = Math.max(1, Math.min(height - y, Math.round(rect.h * height)));
    return { x: x, y: y, w: w, h: h };
  };
  /* True when two page shapes differ enough that saved regions would not line up. */
  M.aspectChanged = function (w1, h1, w2, h2) {
    if (!w1 || !h1 || !w2 || !h2) { return true; }
    return Math.abs((w1 / h1) / (w2 / h2) - 1) > 0.01;
  };
  /* A marker is a point inside the region, in fractions (0 to 1) of the region. */
  M.cleanMarker = function (x, y) {
    x = Number(x); y = Number(y);
    if (!isFinite(x) || !isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) { return null; }
    return { x: Math.round(x * 1e4) / 1e4, y: Math.round(y * 1e4) / 1e4 };
  };

  /* ====================================================================
     Browser-only part
     ==================================================================== */
  function toUserError(err, fallback) {
    if (err && err.userMessage) { return err; }
    var e = new Error((err && err.message) || fallback);
    e.userMessage = fallback;
    e.cause = err;
    return e;
  }

  /* Draws `source` (bitmap or canvas) scaled so its longest side is <= max.
     Large reductions are done in halving steps; one big jump would turn thin
     map lines and small text into noise. */
  M.scaleToCanvas = function (source, w, h, max) {
    var scale = Math.min(1, max / Math.max(w, h));
    var tw = Math.max(1, Math.round(w * scale));
    var th = Math.max(1, Math.round(h * scale));
    var cur = source, cw = w, ch = h;
    while (cw / 2 >= tw && ch / 2 >= th) {
      var nw = Math.max(tw, Math.floor(cw / 2)), nh = Math.max(th, Math.floor(ch / 2));
      var step = document.createElement('canvas');
      step.width = nw; step.height = nh;
      var sctx = step.getContext('2d');
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, nw, nh);
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(cur, 0, 0, nw, nh);
      cur = step; cw = nw; ch = nh;
    }
    var out = document.createElement('canvas');
    out.width = tw; out.height = th;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';                 // transparent PNGs get a white page
    ctx.fillRect(0, 0, tw, th);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur, 0, 0, tw, th);
    return out;
  };

  function canvasToBlob(canvas, type, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (b) { if (b) { resolve(b); } else { reject(new Error('Could not create the thumbnail')); } }, type, quality);
    });
  }

  /* ---------------- Reading the start of a file ---------------- */
  M.readHead = function (file) {
    return file.slice(0, M.HEAD_BYTES).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  };

  /* ---------------- Images ---------------- */
  /* Decodes a Blob to an ImageBitmap that honours EXIF rotation. */
  M.decodeImage = function (blob) {
    if (typeof createImageBitmap !== 'function') {
      return Promise.reject(toUserError(null, 'This browser cannot decode images. Use a current Chrome or Edge.'));
    }
    return createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(function (err) {
      throw toUserError(err, 'This image could not be read. It may be damaged. Try exporting it again.');
    });
  };

  /* Returns { width, height, thumb:Blob, thumbWidth, thumbHeight } for an image. */
  M.processImage = function (blob) {
    return M.decodeImage(blob).then(function (bmp) {
      var w = bmp.width, h = bmp.height;
      if (w * h > M.MAX_PIXELS) {
        if (bmp.close) { bmp.close(); }
        throw toUserError(null, 'This image is ' + w + ' x ' + h + ' pixels, above the ' + Math.round(M.MAX_PIXELS / 1e6) + ' megapixel limit.');
      }
      var canvas = M.scaleToCanvas(bmp, w, h, M.THUMB_MAX);
      if (bmp.close) { bmp.close(); }
      return canvasToBlob(canvas, 'image/jpeg', 0.86).then(function (thumb) {
        return { width: w, height: h, thumb: thumb, thumbWidth: canvas.width, thumbHeight: canvas.height };
      });
    });
  };

  /* ---------------- PDF (bundled pdf.js, loaded on first use) ---------------- */
  var pdfLibPromise = null;
  function base(path) { return new URL(path, document.baseURI).href; }

  M.loadPdfLib = function () {
    if (!pdfLibPromise) {
      pdfLibPromise = import(base('libraries/pdfjs/pdf.min.mjs')).then(function (lib) {
        lib.GlobalWorkerOptions.workerSrc = base('libraries/pdfjs/pdf.worker.min.mjs');
        return lib;
      }, function (err) {
        pdfLibPromise = null;
        throw toUserError(err, 'The PDF reader could not be loaded. Reload the page and try again. PNG, JPG and WEBP maps still work.');
      });
    }
    return pdfLibPromise;
  };

  function pdfError(err) {
    var name = err && err.name;
    if (name === 'PasswordException') { return toUserError(err, 'This PDF is password-protected. Remove the password (print it to a new PDF) and try again.'); }
    if (name === 'InvalidPDFException') { return toUserError(err, 'This PDF is damaged or is not a real PDF, so it was not added.'); }
    if (name === 'MissingPDFException') { return toUserError(err, 'This PDF could not be found.'); }
    return toUserError(err, 'This PDF could not be read. It may be damaged.');
  }

  /* Opens a PDF Blob. Resolves to a handle:
       { numPages, pageSize(n) -> {width,height} in PDF points,
         render(n, maxSide) -> canvas, destroy() }
     Always call destroy() when finished, to free the worker memory. */
  M.openPdf = function (blob) {
    return Promise.all([M.loadPdfLib(), blob.arrayBuffer()]).then(function (parts) {
      var lib = parts[0];
      var task = lib.getDocument({
        data: new Uint8Array(parts[1]),
        isEvalSupported: false,
        wasmUrl: base('libraries/pdfjs/wasm/'),
        standardFontDataUrl: base('libraries/pdfjs/standard_fonts/'),
        useSystemFonts: false
      });
      var destroyed = false;
      return task.promise.then(function (doc) {
        var handle = {
          numPages: doc.numPages,
          pageSize: function (n) {
            return doc.getPage(n).then(function (page) {
              var v = page.getViewport({ scale: 1 });
              return { width: v.width, height: v.height };
            });
          },
          render: function (n, maxSide) {
            return doc.getPage(n).then(function (page) {
              var v1 = page.getViewport({ scale: 1 });
              var scale = Math.min(maxSide / Math.max(v1.width, v1.height), 8);
              var vp = page.getViewport({ scale: scale });
              var canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.floor(vp.width));
              canvas.height = Math.max(1, Math.floor(vp.height));
              var ctx = canvas.getContext('2d');
              return page.render({ canvasContext: ctx, viewport: vp, canvas: canvas, background: '#ffffff' }).promise.then(function () {
                return canvas;
              });
            });
          },
          /* Renders only `rect` (fractions of the page) so that its longest side is about
             maxSide pixels. Used for sharp region previews, thumbnails and retrieval. */
          renderRect: function (n, rect, maxSide) {
            return doc.getPage(n).then(function (page) {
              var v1 = page.getViewport({ scale: 1 });
              var rw = rect.w * v1.width, rh = rect.h * v1.height;
              var scale = Math.min(maxSide / Math.max(rw, rh), 12);
              while (rw * scale * rh * scale > 16e6) { scale *= 0.9; }   // keep the canvas under 16 megapixels
              var vp = page.getViewport({ scale: scale, offsetX: -rect.x * v1.width * scale, offsetY: -rect.y * v1.height * scale });
              var canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(rw * scale));
              canvas.height = Math.max(1, Math.round(rh * scale));
              var ctx = canvas.getContext('2d');
              return page.render({ canvasContext: ctx, viewport: vp, canvas: canvas, background: '#ffffff' }).promise.then(function () { return canvas; });
            });
          },
          destroy: function () {
            if (destroyed) { return Promise.resolve(); }
            destroyed = true;
            return task.destroy().catch(function () { /* already gone */ });
          }
        };
        return handle;
      }, function (err) {
        destroyed = true;
        try { task.destroy(); } catch (e) { /* ignore */ }
        throw pdfError(err);
      });
    });
  };

  /* Returns { width, height, pageCount, thumb, thumbWidth, thumbHeight } for a PDF.
     width/height are the first page in PDF points (1/72 inch). */
  M.processPdf = function (blob) {
    return M.openPdf(blob).then(function (pdf) {
      var done = function () { return pdf.destroy(); };
      return Promise.all([pdf.pageSize(1), pdf.render(1, M.THUMB_MAX * 2)]).then(function (r) {
        var size = r[0], big = r[1];
        var canvas = M.scaleToCanvas(big, big.width, big.height, M.THUMB_MAX);
        return canvasToBlob(canvas, 'image/jpeg', 0.86).then(function (thumb) {
          return {
            width: Math.round(size.width), height: Math.round(size.height), pageCount: pdf.numPages,
            thumb: thumb, thumbWidth: canvas.width, thumbHeight: canvas.height
          };
        });
      }).then(function (v) { return done().then(function () { return v; }); },
              function (err) { return done().then(function () { throw (err && err.userMessage ? err : pdfError(err)); }); });
    });
  };

  /* ---------------- Region rendering ----------------
     Draws a saved region from the ORIGINAL file at the size asked for, so ads get the
     sharpest result the map allows, never an enlarged thumbnail.
     `src` = { kind:'image'|'pdf', blob, page?, pdf? (an open handle), bitmap? (decoded) } */
  M.renderRegion = function (src, rect, maxSide) {
    maxSide = Math.max(16, Math.round(maxSide || 1200));
    if (src.kind === 'pdf') {
      var own = !src.pdf;
      var opening = src.pdf ? Promise.resolve(src.pdf) : M.openPdf(src.blob);
      return opening.then(function (pdf) {
        var job = pdf.renderRect(src.page || 1, rect, maxSide);
        if (!own) { return job; }
        return job.then(function (c) { return pdf.destroy().then(function () { return c; }); },
          function (err) { return pdf.destroy().then(function () { throw (err && err.userMessage ? err : pdfError(err)); }); });
      });
    }
    var bitmapP = src.bitmap ? Promise.resolve(src.bitmap) : M.decodeImage(src.blob);
    return bitmapP.then(function (bmp) {
      var px = M.regionPixels(rect, bmp.width, bmp.height);
      var k = Math.min(1, (maxSide * 2) / Math.max(px.w, px.h));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(px.w * k)); c.height = Math.max(1, Math.round(px.h * k));
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, px.x, px.y, px.w, px.h, 0, 0, c.width, c.height);
      if (!src.bitmap && bmp.close) { bmp.close(); }
      return M.scaleToCanvas(c, c.width, c.height, maxSide);
    });
  };
  M.canvasToBlob = canvasToBlob;

  /* ---------------- Source for the crop editor ----------------
     Resolves { width, height, levels:[{img, scale}], close() }. level 0 is the full
     picture; further levels are half-size copies so zooming out stays smooth and
     sharp. For a PDF the page is drawn once at up to EDITOR_PDF_SIDE pixels. */
  M.EDITOR_PDF_SIDE = 4096;
  function halve(src, w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.floor(w / 2)); c.height = Math.max(1, Math.floor(h / 2));
    var x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }
  M.buildLevels = function (img, w, h) {
    var levels = [{ img: img, scale: 1 }];
    var cur = img, cw = w, ch = h, s = 1;
    while (Math.max(cw, ch) > 900) {
      cur = halve(cur, cw, ch); cw = cur.width; ch = cur.height; s = cw / w;
      levels.push({ img: cur, scale: s });
    }
    return levels;
  };
  M.loadEditorSource = function (kind, blob, pdf, page) {
    if (kind === 'pdf') {
      return pdf.render(page || 1, M.EDITOR_PDF_SIDE).then(function (canvas) {
        return { width: canvas.width, height: canvas.height, levels: M.buildLevels(canvas, canvas.width, canvas.height), close: function () {} };
      });
    }
    return M.decodeImage(blob).then(function (bmp) {
      if (bmp.width * bmp.height > M.MAX_PIXELS) { if (bmp.close) { bmp.close(); } throw toUserError(null, 'This image is too large to edit.'); }
      return { width: bmp.width, height: bmp.height, levels: M.buildLevels(bmp, bmp.width, bmp.height), close: function () { if (bmp.close) { bmp.close(); } } };
    });
  };

  /* ---------------- One entry point used by the library ----------------
     Checks the file, then builds its metadata and thumbnail.
     Resolves { ok:true, type, kind, mime, width, height, pageCount, thumb, ... }
     or { ok:false, code, message } (never throws for a bad file). */
  M.prepare = function (file) {
    return M.readHead(file).then(function (head) {
      var check = M.inspect({ size: file.size, head: head });
      if (!check.ok) { return check; }
      var job = check.kind === 'pdf' ? M.processPdf(file) : M.processImage(file);
      return job.then(function (r) {
        return {
          ok: true, type: check.type, kind: check.kind, mime: check.mime, label: check.label,
          width: r.width, height: r.height, pageCount: r.pageCount || 1,
          thumb: r.thumb, thumbWidth: r.thumbWidth, thumbHeight: r.thumbHeight
        };
      }, function (err) {
        return { ok: false, code: 'unreadable', message: (err && err.userMessage) || 'This file could not be read.' };
      });
    }, function () {
      return { ok: false, code: 'unreadable', message: 'This file could not be read. It may have been moved or deleted since you chose it.' };
    });
  };

  DHA.mapsCore = M;
  if (typeof module !== 'undefined' && module.exports) { module.exports = M; }
})(typeof window !== 'undefined' ? window : globalThis);
