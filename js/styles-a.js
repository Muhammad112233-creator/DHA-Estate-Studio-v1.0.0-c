/* ==========================================================================
   DHA Estate Studio - styles-a.js
   Template styles 1 to 4 (Stage 7).
   1 Luxury Gold   2 Premium Black & Gold   3 Modern White & Blue   4 Corporate
   Each compose() places real elements for story, square and landscape sizes.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = window.DHA, T = DHA.templates, F = T.FONTS;
  var min = Math.min, max = Math.max;

  function diamondRule(b, cx, y, w, color) {
    b.line(cx - w / 2, y, cx - 18, y, color, 2, { role: 'ornament' });
    b.line(cx + 18, y, cx + w / 2, y, color, 2, { role: 'ornament' });
    b.poly([[cx, y - 8], [cx + 8, y], [cx, y + 8], [cx - 8, y]], color, { role: 'ornament' });
  }
  function pill(b, text, x, y, o) {
    if (!text) { return { x: x, y: y, w: 0, h: 0, bottom: y }; }
    var size = o.size || 22, pad = o.pad || 26, h = o.h || size * 2.3;
    var tw = b.measure(text, { size: size, weight: o.weight || 700, fam: o.fam, upper: true, ls: o.ls == null ? 0.16 : o.ls });
    var w = tw + pad * 2;
    var rx = o.center ? x - w / 2 : x;
    b.rect(rx, y, w, h, o.fill, { radius: o.radius == null ? h / 2 : o.radius, stroke: o.stroke, role: 'badge' });
    b.text(text, { x: rx + pad, y: y, w: w - pad * 2, h: h, size: size, weight: o.weight || 700, fam: o.fam, color: o.color, upper: true, ls: o.ls == null ? 0.16 : o.ls, valign: 'middle', align: 'center', maxLines: 1, minSize: 12, role: 'purpose' });
    return { x: rx, y: y, w: w, h: h, bottom: y + h };
  }

  /* ====================================================================== */
  /* 1. Luxury Gold Real Estate                                              */
  /* ====================================================================== */
  T.register({
    id: 'luxury-gold', num: 1, name: 'Luxury Gold Real Estate',
    mood: 'Warm ivory, gold frame and an arched photograph. Classic and prestigious.',
    swatch: ['#faf6ec', '#b8892b', '#1d1812'],
    fonts: 'Playfair Display + Inter',
    suits: { families: ['house', 'apartment'], purposes: ['sale', 'rent'], tone: 'luxury' },
    art: { a: '#6b5a3a', b: '#241c10', glow: 'rgba(255,225,160,0.28)', shape: 'rgba(20,14,6,0.55)', lit: 'rgba(255,225,150,0.85)' },
    compose: function (b, c, fmt) {
      var W = b.w, H = b.h, GOLD = '#b8892b', GOLD2 = '#e3c067', INK = '#2a2118', DARK = '#1d1812';
      b.rect(0, 0, W, H, b.grad(160, [[0, '#fbf8ef'], [1, '#f1e9d6']]), { role: 'background' });
      b.rect(30, 30, W - 60, H - 60, null, { stroke: { color: GOLD, width: 3 }, role: 'frame' });
      b.rect(46, 46, W - 92, H - 92, null, { stroke: { color: GOLD2, width: 1.5 }, role: 'frame' });
      var M = 92;

      function stack(x, y, w, compact, centered) {
        var cur = y, al = centered ? 'center' : 'left';
        var t = b.text(c.title, { x: x, y: cur, w: w, size: b.wide ? 62 : 70, weight: 700, fam: F.serif, color: INK, align: al, lh: 1.1, maxLines: 2, minSize: 34, role: 'title' });
        cur = t.bottom + (t.empty ? 0 : 14);
        var loc = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, weight: 600, color: '#8a6720', upper: true, ls: 0.14, align: al, maxLines: 2, minSize: 14, role: 'location' });
        cur = loc.bottom + 6;
        if (c.landmark && !compact) { var lm = b.text(c.landmark, { x: x, y: cur, w: w, size: 22, italic: true, weight: 500, color: '#6b5a3a', align: al, maxLines: 1, minSize: 14, role: 'landmark' }); cur = lm.bottom + 6; }
        if (!compact) { cur += 12; diamondRule(b, x + w / 2, cur + 8, min(w * 0.5, 340), GOLD); cur += 34; } else { cur += 14; }
        if (c.specs.length) {
          cur = b.specRow(c.specs, x, cur, w, { max: b.wide ? 3 : 4, vsize: 44, vcolor: INK, lcolor: '#8a6720', divider: GOLD2, lsize: 17 }) + 22;
        }
        if (c.price) {
          var r = b.rect(x, cur, w, 10, DARK, { radius: 18, role: 'price-panel', shadow: { color: 'rgba(0,0,0,0.25)', blur: 22, y: 10 } });
          var pb = b.priceBlock(x + 28, cur + 22, w - 56, { align: 'center', color: GOLD2, lcolor: '#d8cfba', size: 64, tcolor: '#e9e0cb', lsize: 18 });
          r.h = pb - cur + 22; cur = r.y + r.h + 18;
        }
        if (c.contact) { cur = b.contactBlock(x, cur, w, { align: 'center', color: INK, lcolor: '#8a6720', psize: 28, nsize: 28 }) + 2; }
        return cur;
      }

      if (b.wide) {
        var pw = 820, ph = H - 2 * M;
        var im = b.photo(0, M, M, pw, ph, { radius: [pw / 2, pw / 2, 14, 14], stroke: { color: GOLD, width: 3 }, role: 'photo' });
        var tx = M + pw + 70, tw = W - M - tx;
        b.stackMiddle(M, H - M, function (y) { var bd = pill(b, c.purposeLabel, tx + tw / 2, y, { fill: GOLD, color: '#1d1812', size: 22, center: true }); return stack(tx, (c.purposeLabel ? bd.bottom + 22 : y), tw, false, true); });
      } else {
        var bottom = H - M + 6, topPhoto = M, badgeH = 54;
        var h1 = b.blockHeight(function (y) { return stack(M, y, W - 2 * M, false, true); });
        var compact = false, avail = bottom - h1 - topPhoto - 40;
        if (avail < (b.tall ? 520 : 300)) { compact = true; h1 = b.blockHeight(function (y) { return stack(M, y, W - 2 * M, true, true); }); avail = bottom - h1 - topPhoto - 40; }
        var ph2 = max(220, avail);
        b.photo(0, M, topPhoto, W - 2 * M, ph2, { radius: [(W - 2 * M) / 2 > ph2 / 2 ? ph2 / 2 : (W - 2 * M) / 2, (W - 2 * M) / 2 > ph2 / 2 ? ph2 / 2 : (W - 2 * M) / 2, 14, 14], stroke: { color: GOLD, width: 3 }, role: 'photo' });
        if (c.purposeLabel) { pill(b, c.purposeLabel, W / 2, topPhoto + ph2 - 27, { fill: GOLD, color: '#1d1812', size: 22, center: true, stroke: { color: '#faf6ec', width: 4 } }); }
        stack(M, topPhoto + ph2 + 40, W - 2 * M, compact, true);
      }
    }
  });

  /* ====================================================================== */
  /* 2. Premium Black & Gold                                                 */
  /* ====================================================================== */
  T.register({
    id: 'black-gold', num: 2, name: 'Premium Black & Gold',
    mood: 'Full-bleed photograph fading into black, a gold ribbon and a solid gold price plate.',
    swatch: ['#0b0b0c', '#d4a62f', '#ffffff'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['house', 'apartment', 'commercial'], purposes: ['sale', 'rent'], tone: 'luxury' },
    art: { a: '#2a2a2e', b: '#0a0a0b', glow: 'rgba(212,166,47,0.28)', shape: 'rgba(0,0,0,0.6)', lit: 'rgba(240,200,90,0.85)', line: 'rgba(212,166,47,0.6)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, GOLD = '#d4a62f', GOLD2 = '#f2d27a';
      b.rect(0, 0, W, H, '#0b0b0c', { role: 'background' });
      b.photo(0, 0, 0, W, H, { role: 'photo' });
      var goldFill = b.grad(120, [[0, '#f2d27a'], [0.5, '#d4a62f'], [1, '#b2851c']]);
      if (b.wide) {
        b.rect(0, 0, W, H, b.grad(90, [[0, 'rgba(8,8,9,0.97)'], [0.5, 'rgba(8,8,9,0.86)'], [0.72, 'rgba(8,8,9,0.15)'], [1, 'rgba(8,8,9,0)']]), { role: 'scrim' });
        var x = 84, w = 780, M = 70;
        b.poly([[0, 0], [260, 0], [200, 60], [0, 60]], goldFill, { role: 'ribbon' });
        b.text(c.purposeLabel, { x: 36, y: 0, w: 170, h: 60, size: 20, weight: 800, fam: F.mont, color: '#0b0b0c', upper: true, ls: 0.18, valign: 'middle', maxLines: 1, minSize: 12, role: 'purpose' });
        b.stackMiddle(110, H - 70, function (y) {
          var cur = y;
          var t = b.text(c.title, { x: x, y: cur, w: w, size: 64, weight: 800, fam: F.mont, color: '#ffffff', upper: true, lh: 1.08, maxLines: 3, minSize: 34, role: 'title' }); cur = t.bottom + 14;
          var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 24, weight: 500, fam: F.sans, color: GOLD2, upper: true, ls: 0.14, maxLines: 2, minSize: 14, role: 'location' }); cur = l.bottom + 22;
          b.line(x, cur, x + 120, cur, GOLD, 4, { role: 'ornament' }); cur += 26;
          if (c.specs.length) { cur = b.specRow(c.specs, x, cur, w, { max: 4, align: 'left', pad: 0, vsize: 46, vfam: F.mont, vcolor: '#ffffff', lcolor: GOLD2, divider: 'rgba(212,166,47,0.5)', lsize: 16 }) + 28; }
          if (c.price) { var r = b.rect(x, cur, w * 0.8, 10, goldFill, { radius: 8, role: 'price-panel' }); var pb = b.priceBlock(x + 26, cur + 20, w * 0.8 - 52, { color: '#0b0b0c', size: 58, fam: F.mont, weight: 800, lsize: 17, tsize: 20 }); r.h = pb - cur + 20; cur = r.y + r.h + 24; }
          if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#ffffff', lcolor: GOLD2, nupper: true }); }
          return cur;
        });
      } else {
        b.rect(0, 0, W, H * 0.22, b.grad(180, [[0, 'rgba(8,8,9,0.7)'], [1, 'rgba(8,8,9,0)']]), { role: 'scrim' });
        b.rect(0, H * 0.3, W, H * 0.7, b.grad(180, [[0, 'rgba(8,8,9,0)'], [0.45, 'rgba(8,8,9,0.82)'], [1, 'rgba(8,8,9,0.98)']]), { role: 'scrim' });
        b.poly([[0, 70], [360, 70], [320, 140], [0, 140]], goldFill, { role: 'ribbon' });
        b.text(c.purposeLabel, { x: 52, y: 70, w: 250, h: 70, size: 26, weight: 800, fam: F.mont, color: '#0b0b0c', upper: true, ls: 0.18, valign: 'middle', maxLines: 1, minSize: 14, role: 'purpose' });
        var M = 70, w = W - 2 * M;
        b.stackBottom(H - 60, function (y) {
          var cur = y;
          var t = b.text(c.title, { x: M, y: cur, w: w, size: b.tall ? 74 : 62, weight: 800, fam: F.mont, color: '#ffffff', upper: true, lh: 1.08, maxLines: 2, minSize: 34, role: 'title' }); cur = t.bottom + 12;
          var l = b.text(c.locationLine || c.cityLine, { x: M, y: cur, w: w, size: 24, weight: 500, fam: F.sans, color: GOLD2, upper: true, ls: 0.14, maxLines: 2, minSize: 14, role: 'location' }); cur = l.bottom + 22;
          b.line(M, cur, M + 120, cur, GOLD, 4, { role: 'ornament' }); cur += 26;
          if (c.specs.length) { cur = b.specRow(c.specs, M, cur, w, { max: 4, align: 'left', pad: 0, vsize: 48, vfam: F.mont, vcolor: '#ffffff', lcolor: GOLD2, divider: 'rgba(212,166,47,0.5)', lsize: 17 }) + 30; }
          if (c.price) { var r = b.rect(M, cur, w, 10, goldFill, { radius: 10, role: 'price-panel', shadow: { color: 'rgba(0,0,0,0.5)', blur: 24, y: 10 } }); var pb = b.priceBlock(M + 32, cur + 24, w - 64, { color: '#0b0b0c', size: 66, fam: F.mont, weight: 800, lsize: 18, tsize: 22 }); r.h = pb - cur + 24; cur = r.y + r.h + 28; }
          if (c.contact) { cur = b.contactBlock(M, cur, w, { color: '#ffffff', lcolor: GOLD2, nupper: true, psize: 30 }); }
          return cur;
        });
      }
    }
  });

  /* ====================================================================== */
  /* 3. Modern White & Blue                                                  */
  /* ====================================================================== */
  T.register({
    id: 'white-blue', num: 3, name: 'Modern White & Blue',
    mood: 'Crisp white page, a diagonal blue header and a floating photo card. Fresh and friendly.',
    swatch: ['#f4f7fb', '#1f5fd6', '#0b1f44'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['house', 'apartment', 'plot', 'commercial'], purposes: ['sale', 'rent'], tone: 'modern' },
    art: { a: '#4a79c9', b: '#16306b', glow: 'rgba(255,255,255,0.3)', shape: 'rgba(10,30,80,0.5)', lit: 'rgba(255,255,255,0.9)', line: 'rgba(255,255,255,0.6)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, BLUE = '#1f5fd6', NAVY = '#0b1f44', SKY = '#e4edfb';
      b.rect(0, 0, W, H, '#f4f7fb', { role: 'background' });
      var blueFill = b.grad(135, [[0, '#2a6cf0'], [1, '#143f9a']]);
      if (b.wide) {
        var split = 760;
        b.poly([[0, 0], [split + 90, 0], [split - 40, H], [0, H]], blueFill, { role: 'shape' });
        b.ellipse(-120, H - 300, 420, 420, 'rgba(255,255,255,0.07)', { role: 'shape' });
        var im = b.photo(0, split + 20, 70, W - split - 70, H - 140, { radius: 34, role: 'photo', shadow: { color: 'rgba(11,31,68,0.35)', blur: 40, y: 16 } });
        var x = 70, w = split - 150;
        b.stackMiddle(60, H - 60, function (y) {
          var cur = y;
          if (c.purposeLabel) { var bd = pill(b, c.purposeLabel, x, cur, { fill: '#ffffff', color: BLUE, size: 20, fam: F.mont, weight: 800 }); cur = bd.bottom + 22; }
          var t = b.text(c.title, { x: x, y: cur, w: w, size: 58, weight: 800, fam: F.mont, color: '#ffffff', lh: 1.1, maxLines: 3, minSize: 32, role: 'title' }); cur = t.bottom + 10;
          var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, weight: 500, color: '#cfe0ff', maxLines: 2, minSize: 14, role: 'location' }); cur = l.bottom + 22;
          if (c.specs.length) {
            var n = min(c.specs.length, 4), cw = (w - (n - 1) * 12) / n, bt = cur;
            c.specs.slice(0, n).forEach(function (s, i) {
              var cx = x + i * (cw + 12); b.rect(cx, cur, cw, 96, 'rgba(255,255,255,0.14)', { radius: 16, stroke: { color: 'rgba(255,255,255,0.28)', width: 1.5 }, role: 'spec-card' });
              var v = b.text(s.value, { x: cx + 6, y: cur + 12, w: cw - 12, size: 34, weight: 800, fam: F.mont, color: '#fff', align: 'center', maxLines: 1, minSize: 16, role: 'spec-value' });
              b.text(s.label, { x: cx + 6, y: v.bottom + 2, w: cw - 12, size: 15, weight: 500, color: '#cfe0ff', align: 'center', upper: true, ls: 0.1, maxLines: 1, minSize: 10, role: 'spec-label' });
              bt = cur + 96;
            }); cur = bt + 22;
          }
          if (c.price) { var r = b.rect(x, cur, w, 10, '#ffffff', { radius: 18, role: 'price-panel', shadow: { color: 'rgba(0,0,0,0.25)', blur: 24, y: 10 } }); var pb = b.priceBlock(x + 26, cur + 20, w - 52, { color: BLUE, lcolor: '#5b6d94', tcolor: '#364b78', size: 54, fam: F.mont, weight: 800, lsize: 16, tsize: 20 }); r.h = pb - cur + 20; cur = r.y + r.h + 22; }
          if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#ffffff', lcolor: '#cfe0ff', psize: 28, nsize: 26 }); }
          return cur;
        });
      } else {
        var bandH = b.tall ? 600 : 400, M = 56;
        b.poly([[0, 0], [W, 0], [W, bandH - 90], [0, bandH + 40]], blueFill, { role: 'shape' });
        b.ellipse(W - 330, -170, 500, 500, 'rgba(255,255,255,0.08)', { role: 'shape' });
        var cur = 60;
        if (c.purposeLabel) { var bd2 = pill(b, c.purposeLabel, M, cur, { fill: '#ffffff', color: BLUE, size: 22, fam: F.mont, weight: 800 }); cur = bd2.bottom + 22; }
        var t2 = b.text(c.title, { x: M, y: cur, w: W - 2 * M, size: b.tall ? 76 : 64, weight: 800, fam: F.mont, color: '#ffffff', lh: 1.08, maxLines: 2, minSize: 36, role: 'title' }); cur = t2.bottom + 10;
        b.text(c.locationLine || c.cityLine, { x: M, y: cur, w: W - 2 * M, size: 24, weight: 500, color: '#d6e5ff', maxLines: 2, minSize: 14, role: 'location' });
        var foot = b.blockHeight(function (y) {
          var q = y;
          if (c.specs.length) { q += 106 + 24; }
          if (c.price) { var pbb = b.priceBlock(0, q + 22, W - 2 * M - 52, { size: 60, fam: F.mont, lsize: 17, tsize: 22 }); q = pbb + 22 + 22; }
          if (c.contact) { q = b.contactBlock(M, q, W - 2 * M, { psize: 28, nsize: 26 }); }
          return q;
        });
        var cardTop = b.tall ? bandH - 270 : bandH - 120, cardBottom = H - 54 - foot - 28;
        b.photo(0, M, max(cardTop, 250), W - 2 * M, max(240, cardBottom - max(cardTop, 250)), { radius: 30, role: 'photo', shadow: { color: 'rgba(11,31,68,0.35)', blur: 36, y: 14 } });
        var y0 = cardBottom + 28;
        if (c.specs.length) {
          var n2 = min(c.specs.length, 4), gap = 14, cw2 = (W - 2 * M - (n2 - 1) * gap) / n2;
          c.specs.slice(0, n2).forEach(function (s, i) {
            var cx = M + i * (cw2 + gap); b.rect(cx, y0, cw2, 106, '#ffffff', { radius: 18, role: 'spec-card', shadow: { color: 'rgba(11,31,68,0.14)', blur: 18, y: 6 } });
            var v = b.text(s.value, { x: cx + 8, y: y0 + 16, w: cw2 - 16, size: 38, weight: 800, fam: F.mont, color: BLUE, align: 'center', maxLines: 1, minSize: 16, role: 'spec-value' });
            b.text(s.label, { x: cx + 8, y: v.bottom + 2, w: cw2 - 16, size: 16, weight: 500, color: '#5b6d94', align: 'center', upper: true, ls: 0.1, maxLines: 1, minSize: 10, role: 'spec-label' });
          });
          y0 += 106 + 24;
        }
        if (c.price) { var r2 = b.rect(M, y0, W - 2 * M, 10, blueFill, { radius: 20, role: 'price-panel' }); var pb2 = b.priceBlock(M + 26, y0 + 22, W - 2 * M - 52, { color: '#ffffff', lcolor: '#cfe0ff', tcolor: '#e3edff', size: 60, fam: F.mont, weight: 800, lsize: 17, tsize: 22 }); r2.h = pb2 - y0 + 22; y0 = r2.y + r2.h + 22; }
        if (c.contact) { b.contactBlock(M, y0, W - 2 * M, { color: NAVY, lcolor: BLUE, psize: 28, nsize: 26 }); }
      }
    }
  });

  /* ====================================================================== */
  /* 4. Corporate Real Estate                                                */
  /* ====================================================================== */
  T.register({
    id: 'corporate', num: 4, name: 'Corporate Real Estate',
    mood: 'Structured grid: header bar, photo mosaic, a clear fact table and a contact bar. Business-like.',
    swatch: ['#ffffff', '#0f2a4a', '#f0a500'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['commercial', 'apartment', 'plot', 'house'], purposes: ['sale', 'rent'], tone: 'corporate' },
    art: { a: '#3b5679', b: '#0f2037', glow: 'rgba(255,255,255,0.22)', shape: 'rgba(8,18,34,0.55)', lit: 'rgba(255,214,120,0.85)', line: 'rgba(255,255,255,0.55)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, NAVY = '#0f2a4a', AMBER = '#f0a500', M = 56, INK = '#16263d';
      b.rect(0, 0, W, H, '#ffffff', { role: 'background' });
      var hh = b.wide ? 120 : 130;
      b.rect(0, 0, W, hh, NAVY, { role: 'header' });
      b.rect(0, hh, W, 8, AMBER, { role: 'accent' });
      b.text('DHA LAHORE', { x: M, y: 0, w: 460, h: hh, size: 28, weight: 800, fam: F.mont, color: '#ffffff', ls: 0.2, valign: 'middle', maxLines: 1, minSize: 16, role: 'brand' });
      if (c.purposeLabel) { var tw = b.measure(c.purposeLabel, { size: 24, weight: 800, fam: F.mont, upper: true, ls: 0.16 }) + 56; b.rect(W - M - tw, hh / 2 - 29, tw, 58, AMBER, { radius: 6, role: 'badge' }); b.text(c.purposeLabel, { x: W - M - tw, y: hh / 2 - 29, w: tw, h: 58, size: 24, weight: 800, fam: F.mont, color: NAVY, upper: true, ls: 0.16, align: 'center', valign: 'middle', maxLines: 1, minSize: 12, role: 'purpose' }); }

      function table(x, y, w, rows, size) {
        var cur = y, rh = size * 2.1;
        rows.forEach(function (r, i) {
          b.rect(x, cur, w, rh, i % 2 ? '#ffffff' : '#eef2f8', { role: 'row' });
          b.text(r.full || r.label, { x: x + 16, y: cur, w: w * 0.5 - 16, h: rh, size: size, weight: 500, color: '#4a5b76', valign: 'middle', maxLines: 1, minSize: 12, role: 'spec-label' });
          b.text(r.value, { x: x + w * 0.5, y: cur, w: w * 0.5 - 16, h: rh, size: size, weight: 700, color: INK, valign: 'middle', align: 'right', maxLines: 1, minSize: 12, role: 'spec-value' });
          cur += rh;
        });
        return cur;
      }
      function priceBar(x, y, w) {
        var r = b.rect(x, y, w, 10, NAVY, { radius: 8, role: 'price-panel' });
        var pb = b.priceBlock(x + 28, y + 20, w - 56, { color: '#ffffff', lcolor: '#f0c35c', tcolor: '#d6e0f0', size: 56, fam: F.mont, weight: 800, lsize: 17, tsize: 20 });
        r.h = pb - y + 20; return r.y + r.h;
      }

      if (b.wide) {
        var colW = 780, x = M, top = hh + 8 + 40;
        var cur = top;
        var t = b.text(c.title, { x: x, y: cur, w: colW, size: 50, weight: 800, fam: F.mont, color: NAVY, lh: 1.1, maxLines: 2, minSize: 30, role: 'title' }); cur = t.bottom + 8;
        var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: colW, size: 22, weight: 500, color: '#4a5b76', maxLines: 2, minSize: 14, role: 'location' }); cur = l.bottom + 22;
        var avail = H - 200 - cur;
        var rows = c.specs.slice(0, max(0, min(6, Math.floor(avail / 54))));
        if (rows.length) { cur = table(x, cur, colW, rows, 22) + 22; }
        if (c.price) { cur = priceBar(x, cur, colW) + 4; }
        // right: photo mosaic
        var gx = M + colW + 50, gw = W - M - gx, gh = H - top - 150;
        if (b.hasPhoto(1)) {
          var mw = gw * 0.64 - 8;
          b.photo(0, gx, top, mw, gh, { radius: 10, role: 'photo' });
          var sh = (gh - 16) / 2; b.photo(1, gx + mw + 16, top, gw - mw - 16, b.hasPhoto(2) ? sh : gh, { radius: 10, role: 'photo' });
          if (b.hasPhoto(2)) { b.photo(2, gx + mw + 16, top + sh + 16, gw - mw - 16, sh, { radius: 10, role: 'photo' }); }
        } else { b.photo(0, gx, top, gw, gh, { radius: 10, role: 'photo' }); }
        b.rect(0, H - 110, W, 110, NAVY, { role: 'footer' });
        if (c.contact) { b.contactBlock(M, H - 100, 700, { color: '#ffffff', lcolor: '#f0c35c', psize: 26, nsize: 24 }); }
      } else {
        var cur2 = hh + 8 + 36;
        var t2 = b.text(c.title, { x: M, y: cur2, w: W - 2 * M, size: b.tall ? 66 : 54, weight: 800, fam: F.mont, color: NAVY, lh: 1.08, maxLines: 2, minSize: 32, role: 'title' }); cur2 = t2.bottom + 8;
        var l2 = b.text(c.locationLine || c.cityLine, { x: M, y: cur2, w: W - 2 * M, size: 24, weight: 500, color: '#4a5b76', maxLines: 2, minSize: 14, role: 'location' }); cur2 = l2.bottom + 24;
        var footH = c.contact ? (c.contact.phone && c.contact.whatsapp && c.contact.phone !== c.contact.whatsapp ? 190 : 150) : 40;
        var blockBelow = b.blockHeight(function (y) {
          var q = y, rowsN = min(b.tall ? 5 : 3, c.specs.length);
          if (rowsN) { q += rowsN * 24 * 2.1 + 24; }
          if (c.price) { q = priceBar(0, q, W - 2 * M) + 10; }
          return q;
        });
        var gh2 = H - footH - blockBelow - cur2 - 26;
        gh2 = max(260, gh2);
        if (b.hasPhoto(1)) {
          var mh = gh2, mw2 = (W - 2 * M) * 0.64 - 8, sh2 = (mh - 16) / 2;
          b.photo(0, M, cur2, mw2, mh, { radius: 10, role: 'photo' });
          b.photo(1, M + mw2 + 16, cur2, W - 2 * M - mw2 - 16, b.hasPhoto(2) ? sh2 : mh, { radius: 10, role: 'photo' });
          if (b.hasPhoto(2)) { b.photo(2, M + mw2 + 16, cur2 + sh2 + 16, W - 2 * M - mw2 - 16, sh2, { radius: 10, role: 'photo' }); }
        } else { b.photo(0, M, cur2, W - 2 * M, gh2, { radius: 10, role: 'photo' }); }
        cur2 += gh2 + 26;
        var rowsN2 = min(b.tall ? 5 : 3, c.specs.length);
        if (rowsN2) { cur2 = table(M, cur2, W - 2 * M, c.specs.slice(0, rowsN2), 24) + 24; }
        if (c.price) { cur2 = priceBar(M, cur2, W - 2 * M); }
        b.rect(0, H - footH, W, footH, NAVY, { role: 'footer' });
        if (c.contact) { b.stackMiddle(H - footH + 8, H - 8, function (y) { return b.contactBlock(M, y, W - 2 * M, { color: '#ffffff', lcolor: '#f0c35c', psize: 28, nsize: 26 }); }); }
      }
    }
  });
})();
