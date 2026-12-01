/* ==========================================================================
   DHA Estate Studio - styles-b.js
   Template styles 5 to 8 (Stage 7).
   5 Minimal Luxury   6 Premium Apartment   7 Modern Residential House   8 Commercial Property
   ========================================================================== */
(function () {
  'use strict';
  var DHA = window.DHA, T = DHA.templates, F = T.FONTS;
  var min = Math.min, max = Math.max;

  function tick(b, x, y, s, color) {      // a small check mark, s = size
    b.line(x, y + s * 0.5, x + s * 0.36, y + s * 0.86, color, max(3, s * 0.14), { cap: 'round', role: 'tick' }).cap = 'round';
    b.line(x + s * 0.36, y + s * 0.86, x + s, y + s * 0.12, color, max(3, s * 0.14), { cap: 'round', role: 'tick' }).cap = 'round';
  }
  /* A list of features with tick marks, in `cols` columns. Returns bottom y. */
  function checklist(b, items, x, y, w, o) {
    var cols = o.cols || 2, size = o.size || 24, rowH = size * 1.9, cw = w / cols, shown = items.slice(0, o.max || 6), bottom = y;
    shown.forEach(function (t, i) {
      var cx = x + (i % cols) * cw, cy = y + Math.floor(i / cols) * rowH;
      b.ellipse(cx, cy + 2, size * 1.2, size * 1.2, o.dot, { role: 'tick-dot' });
      tick(b, cx + size * 0.3, cy + 2 + size * 0.28, size * 0.62, o.tick || '#fff');
      var tx = b.text(t, { x: cx + size * 1.2 + 12, y: cy, w: cw - size * 1.2 - 24, h: size * 1.4, size: size, weight: 500, color: o.color, valign: 'middle', maxLines: 1, minSize: 13, role: 'feature' });
      bottom = max(bottom, cy + size * 1.4);
    });
    return bottom;
  }

  /* ====================================================================== */
  /* 5. Minimal Luxury                                                       */
  /* ====================================================================== */
  T.register({
    id: 'minimal-luxury', num: 5, name: 'Minimal Luxury',
    mood: 'Generous white space, a fine serif headline and a photograph set off by a hairline frame. Quiet and expensive.',
    swatch: ['#f6f3ee', '#1c1b1a', '#9a8f7c'],
    fonts: 'Cormorant Garamond + Inter',
    suits: { families: ['house', 'apartment', 'plot'], purposes: ['sale', 'rent'], tone: 'minimal' },
    art: { a: '#cfc8bb', b: '#8f8678', glow: 'rgba(255,255,255,0.35)', shape: 'rgba(40,36,30,0.45)', lit: 'rgba(255,250,235,0.9)', line: 'rgba(255,255,255,0.6)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, INK = '#1c1b1a', MUTE = '#7a7164', HAIR = '#b9b09f', M = b.wide ? 90 : 84;
      b.rect(0, 0, W, H, '#f6f3ee', { role: 'background' });
      function head(x, y, w) {
        var tag = [c.cityLine, c.purposeLabel ? c.purposeLabel.charAt(0) + c.purposeLabel.slice(1).toLowerCase() : ''].filter(Boolean).join('  —  ');
        return b.text(tag, { x: x, y: y, w: w, size: 20, weight: 500, color: MUTE, upper: true, ls: 0.34, maxLines: 1, minSize: 12, role: 'purpose' }).bottom;
      }
      function details(x, y, w, o) {
        var cur = y;
        var t = b.text(c.title, { x: x, y: cur, w: w, size: o.tsize, weight: 600, fam: F.corm, color: INK, lh: 1.04, maxLines: 3, minSize: 40, role: 'title' }); cur = t.bottom + 16;
        var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, weight: 500, color: MUTE, upper: true, ls: 0.18, maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 28;
        if (c.specs.length) {
          b.line(x, cur, x + w, cur, HAIR, 1.5, { role: 'rule' }); cur += 26;
          cur = b.specRow(c.specs, x, cur, w, { max: o.nspec || 4, align: 'left', pad: 0, vsize: 54, vfam: F.corm, vweight: 600, vcolor: INK, lcolor: MUTE, lsize: 15, ls: 0.22 }) + 26;
          b.line(x, cur, x + w, cur, HAIR, 1.5, { role: 'rule' }); cur += 30;
        }
        if (c.price) { cur = b.priceBlock(x, cur, w, { color: INK, lcolor: MUTE, tcolor: MUTE, size: o.psize || 66, fam: F.mont, weight: 500, lsize: 17, tsize: 22 }) + 30; }
        if (c.contact) { cur = b.contactBlock(x, cur, w, { color: INK, lcolor: MUTE, psize: 26, nsize: 24, nupper: true }); }
        return cur;
      }
      if (b.wide) {
        var px = 1010, pw = W - M - px, ph = H - 2 * 80;
        b.rect(px - 26, 80 + 26, pw, ph, null, { stroke: { color: HAIR, width: 2 }, role: 'frame' });
        b.photo(0, px, 80, pw, ph, { role: 'photo' });
        var w = px - M - 90;
        var hb = head(M, 80, w);
        b.stackMiddle(hb + 20, H - 70, function (y) { return details(M, y, w, { tsize: 84, nspec: 3, psize: 54 }); });
      } else {
        var cur = head(M, 74, W - 2 * M) + 18;
        var t = b.text(c.title, { x: M, y: cur, w: W - 2 * M, size: b.tall ? 104 : 84, weight: 600, fam: F.corm, color: INK, lh: 1.02, maxLines: 2, minSize: 44, role: 'title' }); cur = t.bottom + 14;
        var l = b.text(c.locationLine || c.cityLine, { x: M, y: cur, w: W - 2 * M, size: 22, weight: 500, color: MUTE, upper: true, ls: 0.18, maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 26;
        var below = b.blockHeight(function (y) {
          var q = y;
          if (c.specs.length) { q = b.specRow(c.specs, 0, q + 26, W - 2 * M - 40, { max: 4, vsize: 54, lsize: 15 }) + 26 + 30; }
          if (c.price) { q = b.priceBlock(0, q, W - 2 * M, { size: 66, fam: F.mont, lsize: 17, tsize: 22 }) + 30; }
          if (c.contact) { q = b.contactBlock(0, q, W - 2 * M, { psize: 26, nsize: 24 }); }
          return q;
        });
        var photoH = max(240, H - 70 - below - cur - 30);
        b.rect(M + 26, cur + 26, W - 2 * M - 26, photoH, null, { stroke: { color: HAIR, width: 2 }, role: 'frame' });
        b.photo(0, M + 26, cur, W - 2 * M - 26 - 0, photoH, { role: 'photo' });
        // overlap fix: frame sits behind, offset to the lower-left
        var y2 = cur + photoH + 34;
        if (c.specs.length) {
          b.line(M, y2, W - M, y2, HAIR, 1.5, { role: 'rule' }); y2 += 26;
          y2 = b.specRow(c.specs, M, y2, W - 2 * M, { max: 4, align: 'left', pad: 0, vsize: 54, vfam: F.corm, vweight: 600, vcolor: INK, lcolor: MUTE, lsize: 15, ls: 0.22 }) + 26;
          b.line(M, y2, W - M, y2, HAIR, 1.5, { role: 'rule' }); y2 += 30;
        }
        if (c.price) { y2 = b.priceBlock(M, y2, W - 2 * M, { color: INK, lcolor: MUTE, tcolor: MUTE, size: 66, fam: F.mont, weight: 500, lsize: 17, tsize: 22 }) + 30; }
        if (c.contact) { b.contactBlock(M, y2, W - 2 * M, { color: INK, lcolor: MUTE, psize: 26, nsize: 24, nupper: true }); }
      }
    }
  });

  /* ====================================================================== */
  /* 6. Premium Apartment                                                    */
  /* ====================================================================== */
  T.register({
    id: 'premium-apartment', num: 6, name: 'Premium Apartment',
    mood: 'A photo collage with a floating details card. Puts interiors, bedrooms and the rent first.',
    swatch: ['#0e2a2f', '#e8b27a', '#fbf6ef'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['apartment'], purposes: ['rent', 'sale'], tone: 'lifestyle' },
    art: { a: '#2f6670', b: '#0b2328', glow: 'rgba(255,214,170,0.3)', shape: 'rgba(5,24,28,0.55)', lit: 'rgba(255,214,150,0.9)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, TEAL = '#0e2a2f', SAND = '#e8b27a', CREAM = '#fbf6ef';
      b.rect(0, 0, W, H, b.grad(180, [[0, '#123a41'], [1, TEAL]]), { role: 'background' });

      function collage(x, y, w, h) {
        var gap = 12;
        if (b.hasPhoto(1)) {
          var lw = w * 0.62 - gap / 2;
          b.photo(0, x, y, lw, h, { role: 'photo' });
          var rh = b.hasPhoto(2) ? (h - gap) / 2 : h;
          b.photo(1, x + lw + gap, y, w - lw - gap, rh, { role: 'photo' });
          if (b.hasPhoto(2)) { b.photo(2, x + lw + gap, y + rh + gap, w - lw - gap, rh, { role: 'photo' }); }
        } else { b.photo(0, x, y, w, h, { role: 'photo' }); }
      }
      function card(x, y, w, o) {
        var r = b.rect(x, y, w, 10, CREAM, { radius: 26, role: 'card', shadow: { color: 'rgba(0,0,0,0.35)', blur: 34, y: 14 } });
        var cur = y + 28, ix = x + 34, iw = w - 68;
        if (c.purposeLabel) { var tw = b.measure(c.purposeLabel, { size: 18, weight: 800, fam: F.mont, upper: true, ls: 0.16 }) + 40; b.rect(ix, cur, tw, 40, SAND, { radius: 20, role: 'badge' }); b.text(c.purposeLabel, { x: ix, y: cur, w: tw, h: 40, size: 18, weight: 800, fam: F.mont, color: TEAL, upper: true, ls: 0.16, align: 'center', valign: 'middle', maxLines: 1, minSize: 11, role: 'purpose' }); cur += 40 + 16; }
        var t = b.text(c.title, { x: ix, y: cur, w: iw, size: o.tsize || 52, weight: 800, fam: F.mont, color: TEAL, lh: 1.1, maxLines: 2, minSize: 30, role: 'title' }); cur = t.bottom + 8;
        var l = b.text(c.locationLine || c.cityLine, { x: ix, y: cur, w: iw, size: 21, weight: 500, color: '#4c6a6f', maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 20;
        if (c.specs.length) { b.line(ix, cur, ix + iw, cur, '#e1d6c6', 2, { role: 'rule' }); cur += 18; cur = b.specRow(c.specs, ix, cur, iw, { max: o.nspec || 4, vsize: 40, vfam: F.mont, vweight: 800, vcolor: TEAL, lcolor: '#4c6a6f', lsize: 15, divider: '#e1d6c6' }) + 18; }
        r.h = cur - y + 14; return r.y + r.h;
      }

      if (b.wide) {
        var cw = 1010;
        collage(0, 0, cw, H);
        var x = cw + 60, w = W - x - 60;
        b.stackMiddle(56, H - 56, function (y) {
          var cur = y;
          var t = b.text(c.title, { x: x, y: cur, w: w, size: 54, weight: 800, fam: F.mont, color: '#fff', lh: 1.1, maxLines: 2, minSize: 30, role: 'title' }); cur = t.bottom + 8;
          if (c.purposeLabel) { var pl = b.text(c.purposeLabel, { x: x, y: cur - 0, w: w, size: 18, weight: 800, fam: F.mont, color: SAND, upper: true, ls: 0.2, maxLines: 1, minSize: 11, role: 'purpose' }); cur = pl.bottom + 10; }
          var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, color: '#bcd3d6', maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 24;
          if (c.specs.length) { var n = min(c.specs.length, 4), cw2 = (w - (n - 1) * 10) / n; c.specs.slice(0, n).forEach(function (s, i) { var cx = x + i * (cw2 + 10); b.rect(cx, cur, cw2, 100, 'rgba(255,255,255,0.08)', { radius: 16, stroke: { color: 'rgba(232,178,122,0.5)', width: 1.5 }, role: 'spec-card' }); var v = b.text(s.value, { x: cx + 6, y: cur + 14, w: cw2 - 12, size: 34, weight: 800, fam: F.mont, color: '#fff', align: 'center', maxLines: 1, minSize: 15, role: 'spec-value' }); b.text(s.label, { x: cx + 6, y: v.bottom + 2, w: cw2 - 12, size: 14, weight: 500, color: SAND, upper: true, ls: 0.1, align: 'center', maxLines: 1, minSize: 10, role: 'spec-label' }); }); cur += 100 + 24; }
          if (c.price) { cur = b.priceBlock(x, cur, w, { color: SAND, lcolor: '#bcd3d6', tcolor: '#e7eef0', size: 60, fam: F.mont, weight: 800, lsize: 17, tsize: 22 }) + 22; }
          if (c.features.length) { cur = b.chips(c.features, x, cur, w, { size: 18, fill: 'rgba(255,255,255,0.1)', color: '#fff', stroke: { color: 'rgba(255,255,255,0.25)', width: 1.5 }, maxRows: 2, padX: 16 }) + 22; }
          if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#fff', lcolor: SAND, psize: 26, nsize: 24 }); }
          return cur;
        });
      } else {
        var M = 52, OVER = 120;
        var cardH = b.blockHeight(function (y) { return card(M, y, W - 2 * M, { tsize: b.tall ? 58 : 44, nspec: 4 }) ; }) ;
        function lower(y) {
          var q = y;
          if (c.price) { q = b.priceBlock(M, q, W - 2 * M, { color: SAND, lcolor: '#bcd3d6', tcolor: '#e7eef0', size: b.tall ? 70 : 60, fam: F.mont, weight: 800, lsize: 17, tsize: 22 }) + 22; }
          if (c.features.length && b.tall) { q = b.chips(c.features, M, q, W - 2 * M, { size: 19, fill: 'rgba(255,255,255,0.1)', color: '#fff', stroke: { color: 'rgba(255,255,255,0.25)', width: 1.5 }, maxRows: 2, padX: 16 }) + 22; }
          if (c.contact) { q = b.contactBlock(M, q, W - 2 * M, { color: '#fff', lcolor: SAND, psize: 28, nsize: 26 }); }
          return q;
        }
        var restH = b.blockHeight(lower);
        var ph = Math.max(b.tall ? 560 : 330, H - 50 - restH - 34 - (cardH - OVER));
        collage(0, 0, W, ph);
        var cb = card(M, ph - OVER, W - 2 * M, { tsize: b.tall ? 58 : 44, nspec: 4 });
        lower(cb + 34);
      }
    }
  });

  /* ====================================================================== */
  /* 7. Modern Residential House                                             */
  /* ====================================================================== */
  T.register({
    id: 'modern-house', num: 7, name: 'Modern Residential House',
    mood: 'Warm sand tones, a big rounded photograph with a price tag and a tick-list of features. Friendly family-home feel.',
    swatch: ['#f3e9dc', '#c4572f', '#1f3d36'],
    fonts: 'Playfair Display + Inter',
    suits: { families: ['house'], purposes: ['sale', 'rent'], tone: 'family' },
    art: { a: '#e8c9a0', b: '#b9825a', glow: 'rgba(255,255,255,0.4)', shape: 'rgba(70,35,20,0.5)', lit: 'rgba(255,245,200,0.95)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, SAND = '#f3e9dc', TERRA = '#c4572f', GREEN = '#1f3d36', M = b.wide ? 80 : 64;
      b.rect(0, 0, W, H, SAND, { role: 'background' });
      b.ellipse(W - 340, H - 340, 560, 560, 'rgba(196,87,47,0.08)', { role: 'shape' });
      function tag(x, y, w) {      // price tag
        var p = c.price; if (!p) { return null; }
        var r = b.rect(x, y, w, 10, TERRA, { radius: 22, role: 'price-panel', shadow: { color: 'rgba(120,40,15,0.4)', blur: 26, y: 12 } });
        var pb = b.priceBlock(x + 28, y + 20, w - 56, { color: '#fff', lcolor: '#ffd9c8', tcolor: '#ffe9df', size: 54, fam: F.serif, lsize: 16, tsize: 20 }); r.h = pb - y + 20; return r;
      }
      if (b.wide) {
        var tw = 760, x = M;
        b.stackMiddle(60, H - 60, function (y) {
          var cur = y;
          if (c.purposeLabel) { var pl = b.text(c.purposeLabel, { x: x, y: cur, w: tw, size: 20, weight: 700, color: TERRA, upper: true, ls: 0.26, maxLines: 1, minSize: 12, role: 'purpose' }); cur = pl.bottom + 12; }
          var t = b.text(c.title, { x: x, y: cur, w: tw, size: 70, weight: 700, fam: F.serif, color: GREEN, lh: 1.06, maxLines: 3, minSize: 36, role: 'title' }); cur = t.bottom + 10;
          var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: tw, size: 24, weight: 500, color: '#5a6f68', maxLines: 2, minSize: 14, role: 'location' }); cur = l.bottom + 22;
          if (c.specs.length) { cur = b.specRow(c.specs, x, cur, tw, { max: 4, align: 'left', pad: 0, vsize: 40, vcolor: GREEN, lcolor: '#5a6f68', lsize: 15, divider: '#d9c9b3' }) + 24; }
          if (c.features.length) { cur = checklist(b, c.features, x, cur, tw, { cols: 2, max: 6, size: 22, dot: TERRA, color: GREEN }) + 16; }
          if (c.contact) { cur = b.contactBlock(x, cur + 4, tw, { color: GREEN, lcolor: TERRA, psize: 26, nsize: 24 }); }
          return cur;
        });
        var px = M + tw + 50, pw = W - M - px;
        b.photo(0, px, 70, pw, H - 140, { radius: 44, role: 'photo' });
        if (c.price) { var pr = tag(px - 60, H - 70 - 150, min(480, pw * 0.78)); if (pr) { pr.x = px - 60; } }
      } else {
        var cur2 = 70;
        if (c.purposeLabel) { var pl2 = b.text(c.purposeLabel, { x: M, y: cur2, w: W - 2 * M, size: 22, weight: 700, color: TERRA, upper: true, ls: 0.26, maxLines: 1, minSize: 12, role: 'purpose' }); cur2 = pl2.bottom + 12; }
        var t2 = b.text(c.title, { x: M, y: cur2, w: W - 2 * M, size: b.tall ? 88 : 72, weight: 700, fam: F.serif, color: GREEN, lh: 1.05, maxLines: 2, minSize: 38, role: 'title' }); cur2 = t2.bottom + 10;
        var l2 = b.text(c.locationLine || c.cityLine, { x: M, y: cur2, w: W - 2 * M, size: 24, weight: 500, color: '#5a6f68', maxLines: 2, minSize: 14, role: 'location' }); cur2 = l2.bottom + 26;
        var tagW = min(560, W - 2 * M - 40);
        var tagH = c.price ? b.blockHeight(function (y) { var r = tag(0, y, tagW); return r ? y + r.h : y; }) : 0;
        var over = c.price ? 40 : 0;                         // how far the tag hangs below the photo
        var below = b.blockHeight(function (y) {
          var q = y + over + 28;
          if (c.specs.length) { q = b.specRow(c.specs, 0, q, W - 2 * M, { max: 4, vsize: 40, lsize: 15 }) + 20; }
          if (c.features.length) { q = checklist(b, c.features, 0, q + 6, W - 2 * M, { cols: 2, max: b.tall ? 6 : 4, size: 22 }) + 10; }
          if (c.contact) { q = b.contactBlock(0, q + 10, W - 2 * M, { psize: 26, nsize: 24 }); }
          return q;
        });
        var ph = max(240, H - 56 - below - cur2);
        b.photo(0, M, cur2, W - 2 * M, ph, { radius: 44, role: 'photo' });
        if (c.price) { tag(W - M - tagW - 24, cur2 + ph + over - tagH, tagW); }
        var y = cur2 + ph + over + 28;
        if (c.specs.length) { y = b.specRow(c.specs, M, y, W - 2 * M - (c.price ? 0 : 0), { max: 4, align: 'left', pad: 0, vsize: 40, vcolor: GREEN, lcolor: '#5a6f68', lsize: 15, divider: '#d9c9b3' }) + 24; }
        if (c.features.length) { y = checklist(b, c.features, M, y, W - 2 * M, { cols: 2, max: b.tall ? 6 : 4, size: 22, dot: TERRA, color: GREEN }) + 16; }
        if (c.contact) { b.contactBlock(M, y, W - 2 * M, { color: GREEN, lcolor: TERRA, psize: 26, nsize: 24 }); }
      }
    }
  });

  /* ====================================================================== */
  /* 8. Commercial Property                                                  */
  /* ====================================================================== */
  T.register({
    id: 'commercial', num: 8, name: 'Commercial Property',
    mood: 'Charcoal and amber with an angled photo cut, big figures and a business-focused fact grid.',
    swatch: ['#1b1f24', '#ff9f1c', '#e9edf2'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['commercial', 'plot'], purposes: ['rent', 'sale'], tone: 'business' },
    art: { a: '#4a5563', b: '#14181d', glow: 'rgba(255,159,28,0.3)', shape: 'rgba(8,10,13,0.6)', lit: 'rgba(255,200,110,0.9)', line: 'rgba(255,255,255,0.5)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, CHAR = '#1b1f24', AMBER = '#ff9f1c', LIGHT = '#e9edf2', M = b.wide ? 70 : 56;
      b.rect(0, 0, W, H, CHAR, { role: 'background' });
      function kpis(x, y, w, n) {
        var shown = c.specs.slice(0, n); if (!shown.length) { return y; }
        var gap = 14, cw = (w - gap * (shown.length - 1)) / shown.length, bottom = y;
        shown.forEach(function (s, i) {
          var cx = x + i * (cw + gap); var r = b.rect(cx, y, cw, 10, '#262c33', { radius: 6, role: 'kpi' }); b.rect(cx, y, cw, 6, AMBER, { role: 'accent' });
          var v = b.text(s.value, { x: cx + 14, y: y + 22, w: cw - 28, size: 38, weight: 800, fam: F.mont, color: '#fff', maxLines: 1, minSize: 16, role: 'spec-value' });
          var l = b.text(s.label, { x: cx + 14, y: v.bottom + 4, w: cw - 28, size: 15, weight: 600, color: AMBER, upper: true, ls: 0.14, maxLines: 1, minSize: 10, role: 'spec-label' });
          r.h = l.bottom - y + 18; bottom = max(bottom, y + r.h);
        });
        return bottom;
      }
      function priceStrip(x, y, w, size) {
        var r = b.rect(x, y, w, 10, AMBER, { radius: 6, role: 'price-panel' });
        var pb = b.priceBlock(x + 26, y + 18, w - 52, { color: CHAR, lcolor: '#3b2a0a', tcolor: '#2b1f06', size: size, fam: F.mont, weight: 800, lsize: 16, tsize: 20 }); r.h = pb - y + 18; return y + r.h;
      }
      if (b.wide) {
        var split = 1080;
        b.photo(0, split - 200, 0, W - split + 200, H, { role: 'photo' });
        b.poly([[0, 0], [split + 20, 0], [split - 200, H], [0, H]], CHAR, { role: 'shape' });
        b.poly([[split + 20, 0], [split + 52, 0], [split - 168, H], [split - 200, H]], AMBER, { role: 'accent' });
        var x = M, w = split - 330;
        b.stackMiddle(50, H - 50, function (y) {
          var cur = y;
          if (c.purposeLabel) { var pl = b.text(c.purposeLabel + ' · ' + c.cityLine.toUpperCase(), { x: x, y: cur, w: w, size: 19, weight: 700, color: AMBER, upper: true, ls: 0.22, maxLines: 1, minSize: 11, role: 'purpose' }); cur = pl.bottom + 10; }
          var t = b.text(c.title, { x: x, y: cur, w: w, size: 56, weight: 800, fam: F.mont, color: '#fff', upper: true, lh: 1.06, maxLines: 3, minSize: 30, role: 'title' }); cur = t.bottom + 10;
          var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, color: '#c9d1da', maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 20;
          cur = kpis(x, cur, w, 3) + 20;
          if (c.features.length) { cur = b.chips(c.features, x, cur, w, { size: 17, fill: null, color: '#fff', stroke: { color: 'rgba(255,255,255,0.35)', width: 1.5 }, maxRows: 2, padX: 14, radius: 6 }) + 20; }
          if (c.price) { cur = priceStrip(x, cur, w, 50) + 18; }
          if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#fff', lcolor: AMBER, psize: 26, nsize: 24, nupper: true }); }
          return cur;
        });
      } else {
        function below(y) {
          var cur2 = y;
          var t2 = b.text(c.title, { x: M, y: cur2, w: W - 2 * M, size: b.tall ? 70 : 56, weight: 800, fam: F.mont, color: '#fff', upper: true, lh: 1.06, maxLines: 2, minSize: 32, role: 'title' }); cur2 = t2.bottom + 10;
          var l2 = b.text(c.locationLine || c.cityLine, { x: M, y: cur2, w: W - 2 * M, size: 24, color: '#c9d1da', maxLines: 2, minSize: 14, role: 'location' }); cur2 = l2.bottom + 22;
          cur2 = kpis(M, cur2, W - 2 * M, 3) + 22;
          if (c.features.length && b.tall) { cur2 = b.chips(c.features, M, cur2, W - 2 * M, { size: 19, fill: null, color: '#fff', stroke: { color: 'rgba(255,255,255,0.35)', width: 1.5 }, maxRows: 2, padX: 16, radius: 6 }) + 22; }
          if (c.price) { cur2 = priceStrip(M, cur2, W - 2 * M, 62) + 22; }
          if (c.contact) { cur2 = b.contactBlock(M, cur2, W - 2 * M, { color: '#fff', lcolor: AMBER, psize: 28, nsize: 26, nupper: true }); }
          return cur2;
        }
        var bh = b.blockHeight(below);
        var ph = Math.max(b.tall ? 460 : 300, H - 48 - bh - 40);
        b.photo(0, 0, 0, W, ph + 70, { role: 'photo' });
        b.poly([[0, ph - 10], [W, ph - 90], [W, ph + 80], [0, ph + 80]], CHAR, { role: 'shape' });
        b.poly([[0, ph - 10], [W, ph - 90], [W, ph - 78], [0, ph + 2]], AMBER, { role: 'accent' });
        if (c.purposeLabel) { var tw = b.measure(c.purposeLabel, { size: 24, weight: 800, fam: F.mont, upper: true, ls: 0.16 }) + 56; b.rect(M, 44, tw, 58, AMBER, { radius: 6, role: 'badge' }); b.text(c.purposeLabel, { x: M, y: 44, w: tw, h: 58, size: 24, weight: 800, fam: F.mont, color: CHAR, upper: true, ls: 0.16, align: 'center', valign: 'middle', maxLines: 1, minSize: 12, role: 'purpose' }); }
        below(ph + 40);
      }
    }
  });
})();
