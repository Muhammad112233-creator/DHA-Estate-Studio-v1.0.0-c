/* ==========================================================================
   DHA Estate Studio - export-core.js
   The parts of exporting (Stage 11) that need no page: size presets and limits,
   how a design is fitted into a chosen size, safe file names, and a small PDF
   writer. No library: a PDF that holds one picture per page is simple enough
   to write correctly by hand, and it is checked in the tests with poppler,
   qpdf and pypdf.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var X = {};

  /* ---------------- Sizes ---------------- */
  X.PRESETS = [
    { id: 'story', label: 'Story / Status', w: 1080, h: 1920, names: ['WhatsApp Status', 'Facebook Story', 'Instagram Story'] },
    { id: 'square', label: 'Square post', w: 1080, h: 1080, names: ['Facebook Post', 'Instagram Post'] },
    { id: 'landscape', label: 'Landscape advertisement', w: 1920, h: 1080, names: ['Landscape advertisement'] }
  ];
  X.LIMITS = { minSide: 100, maxSide: 8192, maxPixels: 40e6, losslessPixels: 16e6 };
  X.SCALES = [1, 2, 3];
  X.preset = function (id) { for (var i = 0; i < X.PRESETS.length; i++) { if (X.PRESETS[i].id === id) { return X.PRESETS[i]; } } return null; };

  function whole(v) { v = Math.round(Number(v)); return isFinite(v) ? v : NaN; }
  /* null when the size can be exported, otherwise a plain-language reason. */
  X.checkSize = function (w, h) {
    w = whole(w); h = whole(h);
    if (!(w > 0) || !(h > 0)) { return 'Enter a width and a height in pixels.'; }
    if (w < X.LIMITS.minSide || h < X.LIMITS.minSide) { return 'The smallest size is ' + X.LIMITS.minSide + ' px on each side.'; }
    if (w > X.LIMITS.maxSide || h > X.LIMITS.maxSide) { return 'The largest size is ' + X.LIMITS.maxSide + ' px on each side. Browsers cannot make bigger pictures reliably.'; }
    if (w * h > X.LIMITS.maxPixels) { return 'That is ' + Math.round(w * h / 1e6) + ' million pixels. The limit is ' + Math.round(X.LIMITS.maxPixels / 1e6) + ' million so an older computer does not run out of memory.'; }
    return null;
  };

  /* Like checkSize, but also looks at the working picture 'fill' needs (the whole design, before cropping). */
  X.checkJob = function (sw, sh, W, H, mode) {
    var e = X.checkSize(W, H); if (e) { return e; }
    var L = X.layout(sw, sh, whole(W), whole(H), mode);
    if (L.dw * L.dh > X.LIMITS.maxPixels || Math.max(L.dw, L.dh) > X.LIMITS.maxSide * 2) {
      return 'Filling this shape needs a working picture of ' + Math.round(L.dw * L.dh / 1e6) + ' million pixels before it is cropped. Choose "Keep whole design", or a shape closer to the design.';
    }
    return null;
  };
  X.scaleSize = function (w, h, k) { return { w: Math.round(w * k), h: Math.round(h * k) }; };
  X.megapixels = function (w, h) { return Math.round(w * h / 1e5) / 10; };
  /* Do two sizes have the same shape (within a pixel-rounding tolerance)? */
  X.sameShape = function (aw, ah, bw, bh) { return Math.abs(aw / ah - bw / bh) < 0.004; };

  /* How the design (sw x sh) lands on a W x H picture.
     mode 'fit'  : the whole design is kept; spare space becomes bars
     mode 'fill' : the design covers the picture; the overflow is cropped
     A size that is the design's own shape, give or take a rounding pixel, is 'exact': the design
     covers the picture completely (a few pixels at most are trimmed) and no mode applies.
     Returns { scale, dw, dh, dx, dy, exact } where dw x dh is the size the design is drawn at
     and dx, dy is where its top-left corner lands (negative when cropped). */
  X.layout = function (sw, sh, W, H, mode) {
    var fit = Math.min(W / sw, H / sh), fill = Math.max(W / sw, H / sh);
    var exact = Math.abs(sw * fill - W) <= Math.max(2, W * 0.002) && Math.abs(sh * fill - H) <= Math.max(2, H * 0.002);   // under 0.2% off
    var s = exact || mode === 'fill' ? fill : fit;
    var dw = Math.round(sw * s), dh = Math.round(sh * s);
    return { scale: s, dw: dw, dh: dh, dx: Math.round((W - dw) / 2), dy: Math.round((H - dh) / 2), exact: exact };
  };
  /* Share of the design that is cut off in 'fill' mode (0..1) - shown to the user. */
  X.cropShare = function (sw, sh, W, H) {
    var L = X.layout(sw, sh, W, H, 'fill');
    return L.exact ? 0 : Math.max(0, 1 - (W * H) / (L.dw * L.dh));
  };

  /* ---------------- File names ---------------- */
  X.slug = function (text, max) {
    var s = String(text == null ? '' : text);
    if (s.normalize) { s = s.normalize('NFKD'); }
    s = s.replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s.slice(0, max || 48).replace(/-+$/, '');
  };
  X.fileName = function (title, styleName, w, h, ext) {
    var parts = ['DHA', X.slug(title) || 'advertisement', X.slug(styleName, 24), w + 'x' + h].filter(Boolean);
    return parts.join('-') + '.' + ext;
  };
  /* Keeps a name the user typed usable on Windows, macOS and phones. */
  X.cleanFileName = function (name, ext) {
    var n = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
    n = n.replace(new RegExp('\\.' + ext + '$', 'i'), '');
    if (!n) { n = 'advertisement'; }
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n)) { n = '_' + n; }
    return n.slice(0, 120) + '.' + ext;
  };
  X.fmtBytes = function (n) {
    if (n < 1024) { return n + ' B'; }
    if (n < 1048576) { return Math.round(n / 102.4) / 10 + ' KB'; }
    return Math.round(n / 104857.6) / 10 + ' MB';
  };

  /* ---------------- PDF ---------------- */
  function bytes(str) {   // ASCII / Latin-1 text to bytes
    var a = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) { a[i] = str.charCodeAt(i) & 255; } return a;
  }
  function pdfString(s) {
    s = String(s == null ? '' : s);
    if (/^[\x20-\x7e]*$/.test(s)) { return '(' + s.replace(/[\\()]/g, '\\$&') + ')'; }
    var hex = 'FEFF'; for (var i = 0; i < s.length; i++) { hex += ('0000' + s.charCodeAt(i).toString(16)).slice(-4).toUpperCase(); }
    return '<' + hex + '>';
  }
  function pdfDate(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return '(D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z)';
  }
  X.PX_TO_PT = 0.75;   // 96 pixels per inch on screen = 72 points per inch in a PDF

  /* pages: [{ width, height (pixels), image: { kind: 'jpeg' | 'flate', w, h, data: Uint8Array } }]
     'jpeg'  : a baseline JPEG file, stored as it is (DCTDecode)
     'flate' : raw 8-bit RGB rows, already deflate-compressed (zlib format) by the caller
     meta: { title, author?, date? }. Returns a Uint8Array holding the whole PDF. */
  X.buildPdf = function (pages, meta) {
    if (!pages || !pages.length) { throw new Error('A PDF needs at least one page.'); }
    meta = meta || {};
    var chunks = [], offset = 0, offsets = {};
    function push(u8) { chunks.push(u8); offset += u8.length; }
    function pushText(s) { push(bytes(s)); }
    function obj(n, bodyText, streamBytes) {
      offsets[n] = offset; pushText(n + ' 0 obj\n' + bodyText);
      if (streamBytes) { pushText('\nstream\n'); push(streamBytes); pushText('\nendstream'); }
      pushText('\nendobj\n');
    }
    var total = 3 + pages.length * 3;
    pushText('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    var kids = pages.map(function (p, i) { return (4 + i * 3) + ' 0 R'; }).join(' ');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + pages.length + ' >>');
    var info = '<< /Title ' + pdfString(meta.title || 'Advertisement') + ' /Producer ' + pdfString('DHA Estate Studio') + ' /Creator ' + pdfString('DHA Estate Studio') +
      (meta.author ? ' /Author ' + pdfString(meta.author) : '') + ' /CreationDate ' + pdfDate(meta.date || new Date()) + ' >>';
    obj(3, info);
    pages.forEach(function (p, i) {
      var pageN = 4 + i * 3, contentN = pageN + 1, imageN = pageN + 2;
      var W = Math.round(p.width * X.PX_TO_PT * 100) / 100, H = Math.round(p.height * X.PX_TO_PT * 100) / 100;
      obj(pageN, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /XObject << /Im0 ' + imageN + ' 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ' + contentN + ' 0 R >>');
      var content = bytes('q ' + W + ' 0 0 ' + H + ' 0 0 cm /Im0 Do Q');
      obj(contentN, '<< /Length ' + content.length + ' >>', content);
      var im = p.image, filter = im.kind === 'jpeg' ? '/DCTDecode' : '/FlateDecode';
      obj(imageN, '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter ' + filter + ' /Length ' + im.data.length + ' >>', im.data);
    });
    var xrefAt = offset;
    pushText('xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n');
    for (var n = 1; n <= total; n++) { pushText(('0000000000' + offsets[n]).slice(-10) + ' 00000 n \n'); }
    pushText('trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n');
    var out = new Uint8Array(offset), at = 0;
    chunks.forEach(function (c) { out.set(c, at); at += c.length; });
    return out;
  };

  /* A JPEG file starts with FF D8 and (for DeviceRGB use here) must be baseline/progressive RGB, not CMYK. */
  X.isJpeg = function (u8) { return !!u8 && u8.length > 4 && u8[0] === 0xFF && u8[1] === 0xD8; };
  /* The pixel size written in a JPEG's frame header, or null. */
  X.jpegSize = function (u8) {
    var i = 2;
    while (i + 9 < u8.length) {
      if (u8[i] !== 0xFF) { i++; continue; }
      var m = u8[i + 1];
      if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      var len = (u8[i + 2] << 8) | u8[i + 3];
      if ((m >= 0xC0 && m <= 0xC3) || (m >= 0xC5 && m <= 0xC7) || (m >= 0xC9 && m <= 0xCB) || (m >= 0xCD && m <= 0xCF)) {
        return { h: (u8[i + 5] << 8) | u8[i + 6], w: (u8[i + 7] << 8) | u8[i + 8], comps: u8[i + 9] };
      }
      i += 2 + len;
    }
    return null;
  };
  /* The pixel size written in a PNG header, or null. */
  X.pngSize = function (u8) {
    var sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (!u8 || u8.length < 24) { return null; }
    for (var i = 0; i < 8; i++) { if (u8[i] !== sig[i]) { return null; } }
    return { w: ((u8[16] << 24) | (u8[17] << 16) | (u8[18] << 8) | u8[19]) >>> 0, h: ((u8[20] << 24) | (u8[21] << 16) | (u8[22] << 8) | u8[23]) >>> 0 };
  };

  DHA.exportCore = X;
  if (typeof module !== 'undefined' && module.exports) { module.exports = X; }
})(typeof window !== 'undefined' ? window : globalThis);
