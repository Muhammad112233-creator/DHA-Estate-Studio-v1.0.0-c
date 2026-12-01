/* ==========================================================================
   DHA Estate Studio - templates.js
   The template registry and the builder toolkit (Stage 7).

   A template is a style (palette, fonts, mood) plus a composition function
   that places real elements for one of three canvas sizes. compose() receives
   a Builder; it only ever adds elements for content that exists, so a short
   listing never leaves empty labels or gaps.

   Sizes (from the project brief): 1080 x 1920 story, 1080 x 1080 square,
   1920 x 1080 landscape.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var T = {};
  var max = Math.max, min = Math.min;
  var sc = function () { return DHA.scene; };

  T.FORMATS = [
    { id: 'story', label: 'Story / Status', ratio: '9:16', w: 1080, h: 1920 },
    { id: 'square', label: 'Square post', ratio: '1:1', w: 1080, h: 1080 },
    { id: 'landscape', label: 'Landscape', ratio: '16:9', w: 1920, h: 1080 }
  ];
  T.format = function (id) { return T.FORMATS.filter(function (f) { return f.id === id; })[0] || T.FORMATS[0]; };

  /* Font stacks. "DHA Digits" first so figures stay clear and lining in serif faces. */
  T.FONTS = {
    serif: '"DHA Digits","Playfair Display",Georgia,serif',
    sans: '"Inter","Segoe UI",Arial,sans-serif',
    mont: '"Montserrat","Inter","Segoe UI",Arial,sans-serif',
    corm: '"DHA Digits","Cormorant Garamond",Georgia,serif'
  };

  var styles = [];
  T.STYLES = styles;
  T.register = function (s) { styles.push(s); styles.sort(function (a, b) { return a.num - b.num; }); };
  T.style = function (id) { return styles.filter(function (s) { return s.id === id; })[0] || null; };

  /* ---------------- Placeholder artwork (when no photo is attached) ----------------
     A calm, abstract illustration for the kind of property. It is never presented as a
     photograph and the app tells the user to attach a real photo. */
  function makeArt(family, w, h, pal) {
    var k = Math.min(1, 1000 / Math.max(w, h));
    var c = root.document.createElement('canvas'); c.width = Math.max(2, Math.round(w * k)); c.height = Math.max(2, Math.round(h * k));
    var x = c.getContext('2d'); x.scale(k, k);
    var g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pal.a); g.addColorStop(1, pal.b);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    var rg = x.createRadialGradient(w * 0.7, h * 0.25, 0, w * 0.7, h * 0.25, Math.max(w, h) * 0.7);
    rg.addColorStop(0, pal.glow || 'rgba(255,255,255,0.18)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = rg; x.fillRect(0, 0, w, h);
    var s = Math.min(w, h * 1.25), gy = h * 0.82, shape = pal.shape || 'rgba(0,0,0,0.35)', lit = pal.lit || 'rgba(255,236,170,0.75)';
    x.fillStyle = shape;
    function win(wx, wy, ww, wh) { x.fillStyle = lit; x.fillRect(wx, wy, ww, wh); x.fillStyle = shape; }
    if (family === 'apartment' || family === 'commercial') {
      var n = family === 'apartment' ? 4 : 3, bw = s * (family === 'apartment' ? 0.17 : 0.2), cx0 = w / 2 - (n * bw * 1.25) / 2;
      for (var i = 0; i < n; i++) {
        var bh = s * (0.5 + 0.18 * ((i * 7) % 4) / 3) * (family === 'commercial' ? 1.15 : 1), bx = cx0 + i * bw * 1.25;
        x.fillStyle = shape; x.fillRect(bx, gy - bh, bw, bh);
        var cols = 3, rows = Math.floor(bh / (bw * 0.3));
        for (var r = 1; r < rows; r++) { for (var q = 0; q < cols; q++) { if ((r * 5 + q * 3 + i) % 4) { win(bx + bw * 0.12 + q * bw * 0.28, gy - bh + r * bw * 0.3, bw * 0.17, bw * 0.15); } } }
      }
    } else if (family === 'plot') {
      x.strokeStyle = pal.line || 'rgba(255,255,255,0.45)'; x.lineWidth = Math.max(2, s * 0.004);
      var px = w * 0.2, py = h * 0.3, pw = w * 0.6, ph = h * 0.42;
      for (var j = 0; j <= 6; j++) { x.beginPath(); x.moveTo(px + pw * j / 6 - ph * 0.12 * (j - 3) / 3, py + ph); x.lineTo(px + pw * j / 6, py); x.stroke(); }
      for (var m = 0; m <= 4; m++) { var yy = py + ph * m / 4; x.beginPath(); x.moveTo(px - (ph - (yy - py)) * 0.0, yy); x.lineTo(px + pw, yy); x.stroke(); }
      x.setLineDash([s * 0.02, s * 0.015]); x.strokeRect(px + pw * 0.28, py + ph * 0.18, pw * 0.44, ph * 0.64); x.setLineDash([]);
      x.fillStyle = pal.line || 'rgba(255,255,255,0.65)';
      [[0.28, 0.18], [0.72, 0.18], [0.28, 0.82], [0.72, 0.82]].forEach(function (p) { x.beginPath(); x.arc(px + pw * p[0], py + ph * p[1], s * 0.012, 0, Math.PI * 2); x.fill(); });
    } else {   // house
      var hw = s * 0.52, hx = w / 2 - hw / 2, hh = s * 0.26;
      x.fillStyle = shape;
      x.fillRect(hx, gy - hh, hw, hh);
      x.beginPath(); x.moveTo(hx - hw * 0.06, gy - hh); x.lineTo(w / 2, gy - hh - s * 0.19); x.lineTo(hx + hw * 1.06, gy - hh); x.closePath(); x.fill();
      x.fillRect(hx + hw * 0.7, gy - hh - s * 0.2, hw * 0.06, s * 0.14);
      win(hx + hw * 0.1, gy - hh * 0.8, hw * 0.16, hh * 0.38); win(hx + hw * 0.34, gy - hh * 0.8, hw * 0.16, hh * 0.38); win(hx + hw * 0.72, gy - hh * 0.8, hw * 0.16, hh * 0.38);
      x.fillStyle = shape; x.beginPath(); x.arc(hx - hw * 0.12, gy - s * 0.1, s * 0.09, 0, Math.PI * 2); x.fill(); x.fillRect(hx - hw * 0.135, gy - s * 0.1, s * 0.015, s * 0.1);
      x.beginPath(); x.arc(hx + hw * 1.14, gy - s * 0.08, s * 0.075, 0, Math.PI * 2); x.fill(); x.fillRect(hx + hw * 1.133, gy - s * 0.08, s * 0.015, s * 0.08);
    }
    if (family !== 'plot') { x.fillStyle = shape; x.fillRect(0, gy, w, h - gy); }
    return c;
  }
  T.makeArt = makeArt;

  /* ---------------- Builder ---------------- */
  function Builder(fmt, content, info, style) {
    this.w = fmt.w; this.h = fmt.h; this.fmt = fmt; this.c = content; this.info = info || { photos: 0, map: false };
    this.style = style; this.els = []; this.assets = {}; this.n = 0;
    this.wide = fmt.wide != null ? fmt.wide : fmt.w > fmt.h; this.tall = fmt.tall != null ? fmt.tall : fmt.h > fmt.w * 1.3;   // a format shortened for the brand bar keeps the shape class of the full size
  }
  var BP = Builder.prototype;
  BP._add = function (el, o) {
    o = o || {};
    el.id = o.id || el.type + (++this.n);
    if (o.role) { el.role = o.role; }
    ['opacity', 'shadow', 'stroke', 'radius'].forEach(function (k) { if (o[k] != null) { el[k] = o[k]; } });
    this.els.push(el); return el;
  };
  BP.rect = function (x, y, w, h, fill, o) { return this._add({ type: 'rect', x: x, y: y, w: w, h: h, fill: fill }, o); };
  BP.ellipse = function (x, y, w, h, fill, o) { return this._add({ type: 'ellipse', x: x, y: y, w: w, h: h, fill: fill }, o); };
  BP.line = function (x1, y1, x2, y2, color, width, o) { var e = this._add({ type: 'line', x1: x1, y1: y1, x2: x2, y2: y2, color: color, width: width }, o); if (o && o.dash) { e.dash = o.dash; } return e; };
  BP.poly = function (points, fill, o) { return this._add({ type: 'poly', points: points, fill: fill }, o); };
  BP.glass = function (x, y, w, h, o) {
    o = o || {};
    var e = this._add({ type: 'glass', x: x, y: y, w: w, h: h, blur: o.blur == null ? 18 : o.blur, fill: o.fill || 'rgba(255,255,255,0.16)' }, o);
    if (!e.stroke) { e.stroke = { color: 'rgba(255,255,255,0.35)', width: 2 }; }
    return e;
  };
  BP.grad = function (angle, stops) { return { type: 'linear', angle: angle, stops: stops }; };
  BP.radial = function (cx, cy, r, stops) { return { type: 'radial', cx: cx, cy: cy, r: r, stops: stops }; };

  /* Text. Returns the element; el.bottom is where the next block may start. */
  BP.text = function (str, o) {
    str = str == null ? '' : String(str);
    if (!str.trim()) { return { bottom: o.y, empty: true, lay: { w: 0, h: 0, lines: [] } }; }
    var el = {
      type: 'text', text: str, x: o.x, y: o.y, w: o.w, h: o.h == null ? null : o.h,
      font: { family: o.fam || T.FONTS.sans, size: o.size || 28, weight: o.weight || 400, style: o.italic ? 'italic' : 'normal' },
      color: o.color || '#000', align: o.align || 'left', valign: o.valign || 'top', lh: o.lh || 1.2, ls: o.ls || 0,
      upper: !!o.upper, maxLines: o.maxLines || 0, minSize: o.minSize || (o.size || 28) * 0.55, shadow: o.shadow || null
    };
    this._add(el, o);
    sc().layoutText(el);
    el.bottom = el.y + (el.h == null ? el.lay.h : el.h);
    el.inkBottom = el.lay.y + el.lay.h;
    return el;
  };
  /* Width of a single line of text in the given style, without adding anything. */
  BP.measure = function (str, o) {
    var el = { text: str, x: 0, y: 0, w: 99999, h: null, font: { family: o.fam || T.FONTS.sans, size: o.size, weight: o.weight || 400, style: o.italic ? 'italic' : 'normal' }, align: 'left', valign: 'top', lh: 1.2, ls: o.ls || 0, upper: !!o.upper, minSize: o.size };
    return sc().layoutText(el).w;
  };

  /* Measures what fn(y) would occupy (it returns its bottom y), then removes it again. */
  BP.blockHeight = function (fn) {
    var n0 = this.els.length, nn = this.n, a0 = Object.keys(this.assets).length;
    var bottom = fn(0);
    this.els.length = n0; this.n = nn;
    return bottom;
  };
  /* Places fn so that its last line ends at `bottom`. Returns the top y. */
  BP.stackBottom = function (bottom, fn) { var h = this.blockHeight(fn); fn(bottom - h); return bottom - h; };
  /* Same, centred inside [top, bottom]. */
  BP.stackMiddle = function (top, bottom, fn) { var h = this.blockHeight(fn), y = top + (bottom - top - h) / 2; fn(Math.max(top, y)); return Math.max(top, y); };

  /* Photo number i (0 = cover). Cover falls back to artwork when no photo is attached. */
  BP.hasPhoto = function (i) { return i < this.info.photos; };
  BP.photo = function (i, x, y, w, h, o) {
    o = o || {};
    if (this.hasPhoto(i)) {
      var e = this._add({ type: 'image', src: 'photo' + i, x: x, y: y, w: w, h: h, fit: 'cover', focal: o.focal || [0.5, 0.5] }, o);
      if (o.tint) { e.tint = o.tint; }
      return e;
    }
    if (i > 0) { return null; }
    return this.art(x, y, w, h, o);
  };
  BP.art = function (x, y, w, h, o) {
    o = o || {};
    var pal = o.pal || (this.style && this.style.art) || { a: '#2b3a55', b: '#101a2c' };
    var key = 'art' + (++this.n);
    var spec = { family: this.c.family || 'house', w: Math.round(w), h: Math.round(h), pal: pal };
    this.assets[key] = makeArt(spec.family, spec.w, spec.h, spec.pal);
    var e = this._add({ type: 'image', src: key, x: x, y: y, w: w, h: h, fit: 'cover', art: true, artSpec: spec }, o);   // artSpec lets the editor redraw it identically
    if (o.tint) { e.tint = o.tint; }
    return e;
  };
  BP.map = function (x, y, w, h, o) {
    o = o || {};
    if (!this.info.map) { return null; }
    var e = this._add({ type: 'image', src: 'map', x: x, y: y, w: w, h: h, fit: 'contain', bg: o.bg || '#ffffff' }, o);
    if (this.info.marker) { e.marker = { x: this.info.marker.x, y: this.info.marker.y, color: o.markerColor || '#d32f2f' }; }
    return e;
  };

  /* ---- shared content blocks ---- */
  /* Facts as equal cells: big value over a small label. Returns the bottom y. */
  BP.specRow = function (specs, x, y, w, o) {
    o = o || {};
    var n = Math.min(specs.length, o.max || 4);
    if (!n) { return y; }
    var cw = w / n, bottom = y, self = this;
    specs.slice(0, n).forEach(function (s, i) {
      var cx = x + i * cw, pad = o.pad == null ? 8 : o.pad;
      var v = self.text(s.value, { x: cx + pad, y: y, w: cw - pad * 2, size: o.vsize || 44, weight: o.vweight || 700, fam: o.vfam || T.FONTS.serif, color: o.vcolor, align: o.align || 'center', lh: 1.1, maxLines: 1, minSize: (o.vsize || 44) * 0.42, role: 'spec-value' });
      var l = self.text(s.label, { x: cx + pad, y: v.bottom + (o.gap == null ? 6 : o.gap), w: cw - pad * 2, size: o.lsize || 18, weight: o.lweight || 500, fam: o.lfam || T.FONTS.sans, color: o.lcolor, align: o.align || 'center', upper: o.upper !== false, ls: o.ls == null ? 0.12 : o.ls, maxLines: 1, minSize: 12, role: 'spec-label' });
      bottom = Math.max(bottom, l.bottom);
      if (o.divider && i < n - 1) { self.line(cx + cw, y + 4, cx + cw, l.bottom - 2, o.divider, 2, { role: 'divider' }); }
    });
    return bottom;
  };

  /* Pills that wrap to several lines inside the width. Returns bottom y. */
  BP.chips = function (items, x, y, w, o) {
    o = o || {};
    var size = o.size || 22, padX = o.padX == null ? 20 : o.padX, h = o.h || size * 2.1, gap = o.gap == null ? 12 : o.gap;
    var cx = x, cy = y, rows = 0, maxRows = o.maxRows || 3, self = this, shown = 0;
    for (var i = 0; i < items.length; i++) {
      var tw = Math.min(w - padX * 2, this.measure(items[i], { size: size, weight: o.weight || 600, fam: o.fam, upper: o.upper, ls: o.ls }));
      var cw = tw + padX * 2;
      if (cx + cw > x + w + 0.5 && cx > x) { rows++; cx = x; cy += h + gap; }
      if (rows >= maxRows) { break; }
      this.rect(cx, cy, cw, h, o.fill, { radius: o.radius == null ? h / 2 : o.radius, stroke: o.stroke, role: 'chip' });
      this.text(items[i], { x: cx + padX, y: cy, w: cw - padX * 2, h: h, size: size, weight: o.weight || 600, fam: o.fam, color: o.color, valign: 'middle', align: 'center', upper: o.upper, ls: o.ls, maxLines: 1, minSize: size * 0.7, role: 'chip-text' });
      cx += cw + gap; shown++;
    }
    return shown ? cy + h : y;
  };

  /* Price: small label, large amount, words and note. Returns bottom y. */
  BP.priceBlock = function (x, y, w, o) {
    var p = this.c.price; if (!p) { return y; }
    o = o || {};
    var cur = y, self = this;
    if (o.label !== false) {
      var lb = this.text(p.label, { x: x, y: cur, w: w, size: o.lsize || 20, weight: 600, fam: T.FONTS.sans, color: o.lcolor || o.color, align: o.align, upper: true, ls: 0.16, maxLines: 1, role: 'price-label', minSize: 13 });
      cur = lb.bottom + (o.lgap == null ? 8 : o.lgap);
    }
    var amt = this.text(p.text, { x: x, y: cur, w: w, size: o.size || 72, weight: o.weight || 700, fam: o.fam || T.FONTS.serif, color: o.color, align: o.align, lh: 1.08, maxLines: 1, minSize: (o.size || 72) * 0.45, role: 'price', shadow: o.shadow });
    cur = amt.bottom;
    var tail = [p.suffix, p.words && p.words.toLowerCase() !== p.text.toLowerCase() ? '(' + p.words + ')' : '', p.note].filter(Boolean).join(' · ');
    if (tail && o.tail !== false) {
      var t = this.text(tail, { x: x, y: cur + (o.tgap == null ? 6 : o.tgap), w: w, size: o.tsize || 24, weight: 500, fam: T.FONTS.sans, color: o.tcolor || o.color, align: o.align, maxLines: 2, role: 'price-note', minSize: 14, shadow: o.shadow });
      cur = t.bottom;
    }
    return cur;
  };

  /* Contact lines. Returns bottom y. */
  BP.contactBlock = function (x, y, w, o) {
    var k = this.c.contact; if (!k) { return y; }
    o = o || {};
    var cur = y;
    if (k.name) { cur = this.text(k.name, { x: x, y: cur, w: w, size: o.nsize || 30, weight: 700, fam: o.nfam || T.FONTS.sans, color: o.color, align: o.align, maxLines: 1, minSize: 16, role: 'dealer', upper: !!o.nupper, ls: o.nupper ? 0.08 : 0 }).bottom + 4; }
    var same = k.phone && k.whatsapp && k.phone === k.whatsapp;
    var lines = same ? [['Call / WhatsApp', k.phone]] : [k.phone ? ['Call', k.phone] : null, k.whatsapp ? ['WhatsApp', k.whatsapp] : null].filter(Boolean);
    var self = this;
    lines.forEach(function (l) {
      var s = o.psize || 28;
      var label = self.measure(l[0] + '  ', { size: s * 0.72, weight: 600, upper: true, ls: 0.1 });
      var pw = self.measure(l[1], { size: s, weight: 700, fam: T.FONTS.sans });
      var x0 = x;
      if (o.align === 'center') { x0 = x + max(0, (w - (label + 6 + pw)) / 2); }
      else if (o.align === 'right') { x0 = x + max(0, w - (label + 6 + pw)); }
      var lbl = self.text(l[0], { x: x0, y: cur + (s * 0.18), w: label, size: s * 0.72, weight: 600, color: o.lcolor || o.color, upper: true, ls: 0.1, maxLines: 1, role: 'contact-label', minSize: 11, align: 'left' });
      var ph = self.text(l[1], { x: x0 + label + 6, y: cur, w: min(w - label - 6, pw + 8), size: s, weight: 700, color: o.color, maxLines: 1, minSize: 14, role: 'phone', fam: T.FONTS.sans });
      cur = Math.max(ph.bottom, lbl.bottom) + 4;
    });
    return cur;
  };

  T.Builder = Builder;

  /* ---------------- Build and assets ---------------- */
  /* Builds the scene (sync). Fonts must already be loaded: use T.make() from the UI. */
  T.build = function (styleId, formatId, content, info) {
    var st = T.style(styleId), fmt = T.format(formatId);
    if (!st) { throw new Error('Unknown template style: ' + styleId); }
    info = info || { photos: 0, map: false };
    /* Stage 13: with a brand bar the style is composed on a canvas that is shorter by the bar's height,
       then the bar is added underneath. Without a brand the design is exactly what it was before. */
    var snap = info.brand && info.brand.show ? info.brand : null, cf = fmt;
    if (snap) { cf = { id: fmt.id, label: fmt.label, ratio: fmt.ratio, w: fmt.w, h: fmt.h - DHA.brandCore.strip(fmt.id), wide: fmt.w > fmt.h, tall: fmt.h > fmt.w * 1.3 }; }
    var b = new Builder(cf, content, info, st);
    st.compose(b, content, cf, b.info);
    if (snap) { T.brandBar(b, fmt, snap, info.logoSize || null); }
    return { w: fmt.w, h: fmt.h, style: st.id, format: fmt.id, elements: b.els, assets: b.assets, bg: st.bg };
  };

  /* The brand bar: a strip along the bottom edge with the logo and the estate name. Only what the dealer
     entered is drawn; nothing else is ever added. */
  T.brandBar = function (b, fmt, snap, logoSize) {
    var L = DHA.brandCore.barLayout(fmt, snap, logoSize), fam = T.FONTS[snap.font] || T.FONTS.serif;
    b.rect(0, L.y, fmt.w, L.h, L.bg, { role: 'estate-bar' });
    b.rect(0, L.y, fmt.w, L.accentH, L.accent, { role: 'estate-accent' });
    if (L.logo) { b._add({ type: 'image', src: 'logo', x: L.logo.x, y: L.logo.y, w: L.logo.w, h: L.logo.h, fit: 'contain' }, { role: 'estate-logo' }); }
    if (L.name) { b.text(snap.estateName, { x: L.name.x, y: L.name.y, w: L.name.w, h: L.name.h, size: L.name.size, weight: 700, fam: fam, color: L.fg, maxLines: 1, minSize: L.name.size * 0.45, valign: 'middle', role: 'estate-name' }); }
    if (L.sub) { b.text(snap.contactLine, { x: L.sub.x, y: L.sub.y, w: L.sub.w, h: L.sub.h, size: L.sub.size, weight: 500, fam: T.FONTS.sans, color: L.fg, maxLines: 1, minSize: L.sub.size * 0.6, valign: 'middle', opacity: 0.85, role: 'estate-line' }); }
  };
  T.make = function (styleId, formatId, content, info) {
    return sc().ensureFonts().then(function () { return T.build(styleId, formatId, content, info); });
  };

  /* Loads the property's photos and map region as drawable canvases.
     Resolves { assets, info:{photos, map, marker, missing} }. A missing or damaged photo is skipped, never fatal. */
  T.loadAssets = function (raw, opts) {
    opts = opts || {};
    var maxSide = opts.maxSide || 1600, assets = {}, info = { photos: 0, map: false, marker: null, missing: 0, problems: [], photoIds: [] };
    var C = DHA.mapsCore, ids = DHA.imagesCore.parsePhotoIds(raw.photos);
    /* Stage 13: the brand (a snapshot) and its logo, drawn small. A missing logo only means the bar has no logo. */
    var brandStep = Promise.resolve();
    if (opts.brand && opts.brand.show) {
      info.brand = opts.brand;
      if (opts.brand.logoKey && DHA.brandStore) {
        brandStep = DHA.brandStore.loadLogo(opts.brand.logoKey, 600).then(function (cv) {
          if (cv) { assets.logo = cv; info.logoSize = { w: cv.width, h: cv.height }; } else { info.problems.push('The brand logo could not be read, so the brand bar has no logo.'); }
        });
      }
    }
    return brandStep.then(function () { return ids; }).then(function (ids) { return ids.reduce(function (p, id) {
      return p.then(function () {
        return DHA.images.getFile(id).then(function (blob) {
          if (!blob) { info.missing++; return; }
          return C.decodeImage(blob).then(function (bmp) {
            var cv = C.scaleToCanvas(bmp, bmp.width, bmp.height, maxSide); if (bmp.close) { bmp.close(); }
            assets['photo' + info.photos] = cv; info.photoIds.push(id); info.photos++;
          });
        }).catch(function (e) { info.missing++; info.problems.push((e && e.userMessage) || 'A photo could not be read.'); });
      });
    }, Promise.resolve()).then(function () {
      if (opts.map === false || !raw.phase || !C.blockKey(raw.block)) { return; }
      return DHA.regions.find(raw.phase, raw.block).then(function (region) {
        if (!region) { return; }
        return DHA.regions.render(region.id, maxSide).then(function (r) {
          assets.map = r.canvas; info.map = true;
          var key = raw.phase + '|' + C.blockKey(raw.block);
          if (raw.markerFor === key && raw.markerX !== '' && raw.markerY !== '') { info.marker = C.cleanMarker(raw.markerX, raw.markerY); }
        });
      }).catch(function (e) { info.problems.push((e && e.userMessage) || 'The block map could not be drawn.'); });
    }).then(function () { return { assets: assets, info: info }; }); });
  };
  /* Puts the photos in the order the layout engine suggests (cover first). Only the pictures in
     memory are re-labelled: the saved property is never touched. Ids not in `order` keep their place after it. */
  T.applyPhotoOrder = function (loaded, order) {
    var ids = (loaded.info.photoIds || []).slice();
    if (!order || !order.length || ids.length < 2) { return loaded; }
    var want = order.filter(function (id) { return ids.indexOf(id) > -1; });
    ids.forEach(function (id) { if (want.indexOf(id) < 0) { want.push(id); } });
    var assets = {}, k;
    for (k in loaded.assets) { if (!/^photo\d+$/.test(k)) { assets[k] = loaded.assets[k]; } }
    want.forEach(function (id, i) { assets['photo' + i] = loaded.assets['photo' + ids.indexOf(id)]; });
    var info = {}; for (k in loaded.info) { info[k] = loaded.info[k]; } info.photoIds = want;
    return { assets: assets, info: info };
  };
  T.disposeAssets = function (a) { Object.keys(a || {}).forEach(function (k) { if (a[k] && a[k].width) { a[k].width = 0; a[k].height = 0; } }); };

  DHA.templates = T;
  if (typeof module !== 'undefined' && module.exports) { module.exports = T; }
})(typeof window !== 'undefined' ? window : globalThis);
