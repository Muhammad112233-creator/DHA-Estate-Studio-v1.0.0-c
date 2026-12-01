/* ==========================================================================
   DHA Estate Studio - styles-c.js
   Template styles 9 to 12 (Stage 7).
   9 Professional Plot   10 Modern Glassmorphism   11 Elegant Dark   12 Premium DHA Branding
   ========================================================================== */
(function () {
  'use strict';
  var DHA = window.DHA, T = DHA.templates, F = T.FONTS;
  var min = Math.min, max = Math.max;

  function spec(c, key) { return c.specs.filter(function (s) { return s.key === key; })[0] || null; }

  /* ====================================================================== */
  /* 9. Professional Plot Advertisement                                      */
  /* ====================================================================== */
  T.register({
    id: 'plot', num: 9, name: 'Professional Plot Advertisement',
    mood: 'Plot size in giant type with the saved block map beside it. Location and dimensions come first.',
    swatch: ['#0f3a24', '#c8e36b', '#f5f2e8'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['plot'], purposes: ['sale', 'rent'], tone: 'location' },
    art: { a: '#1d5a3a', b: '#0a2a1a', glow: 'rgba(200,227,107,0.25)', shape: 'rgba(5,25,15,0.5)', lit: 'rgba(200,227,107,0.85)', line: 'rgba(200,227,107,0.55)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, GREEN = '#0f3a24', LIME = '#c8e36b', PAPER = '#f5f2e8', M = b.wide ? 70 : 60;
      b.rect(0, 0, W, H, b.grad(160, [[0, '#14482d'], [1, '#0a2a1a']]), { role: 'background' });
      var area = spec(c, 'plotArea'), dims = spec(c, 'dimensions');

      function head(x, y, w, big) {
        var cur = y;
        if (c.purposeLabel) {
          var tw = b.measure(c.purposeLabel, { size: 20, weight: 800, fam: F.mont, upper: true, ls: 0.18 }) + 44;
          b.rect(x, cur, tw, 46, LIME, { radius: 23, role: 'badge' });
          b.text(c.purposeLabel, { x: x, y: cur, w: tw, h: 46, size: 20, weight: 800, fam: F.mont, color: GREEN, upper: true, ls: 0.18, align: 'center', valign: 'middle', maxLines: 1, minSize: 11, role: 'purpose' });
          cur += 46 + 18;
        }
        if (area) {
          var a = b.text(area.value, { x: x, y: cur, w: w, size: big, weight: 800, fam: F.mont, color: '#fff', lh: 1.0, maxLines: 1, minSize: 40, role: 'title' }); cur = a.bottom + 6;
          var ty = b.text(c.typeLabel + (c.purpose === 'rent' ? ' for rent' : ' for sale'), { x: x, y: cur, w: w, size: 28, weight: 600, color: LIME, upper: true, ls: 0.14, maxLines: 1, minSize: 14, role: 'subtitle' }); cur = ty.bottom + 14;
        } else {
          var t = b.text(c.title, { x: x, y: cur, w: w, size: big * 0.62, weight: 800, fam: F.mont, color: '#fff', lh: 1.05, maxLines: 3, minSize: 32, role: 'title' }); cur = t.bottom + 14;
        }
        var loc = b.text(c.locationShort || c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 32, weight: 700, color: '#fff', upper: true, ls: 0.08, maxLines: 2, minSize: 16, role: 'location' }); cur = loc.bottom + 8;
        var rest = c.locationLine && c.locationLine !== c.locationShort ? c.locationLine.replace(c.locationShort, '').replace(/^[,\s]+/, '') : '';
        if (rest) { var l2 = b.text(rest, { x: x, y: cur, w: w, size: 22, color: '#b9d3c2', maxLines: 1, minSize: 13, role: 'location-detail' }); cur = l2.bottom + 8; }
        if (c.landmark) { var lm = b.text(c.landmark, { x: x, y: cur, w: w, size: 21, italic: true, color: '#b9d3c2', maxLines: 1, minSize: 13, role: 'landmark' }); cur = lm.bottom + 8; }
        if (dims) {
          cur += 6; var dw = b.measure('Size  ' + dims.value, { size: 26, weight: 700 }) + 40;
          b.rect(x, cur, min(dw, w), 52, 'rgba(200,227,107,0.15)', { radius: 10, stroke: { color: LIME, width: 2 }, role: 'chip' });
          b.text('Size  ' + dims.value, { x: x + 20, y: cur, w: min(dw, w) - 40, h: 52, size: 26, weight: 700, color: LIME, valign: 'middle', maxLines: 1, minSize: 13, role: 'chip-text' }); cur += 52;
        }
        return cur;
      }
      function mapPanel(x, y, w, h) {
        b.rect(x, y, w, h, PAPER, { radius: 24, role: 'map-panel', shadow: { color: 'rgba(0,0,0,0.45)', blur: 34, y: 14 } });
        if (b.info.map) { b.map(x + 14, y + 14, w - 28, h - 28, { radius: 14, bg: '#ffffff', role: 'map' }); }
        else { b.art(x + 14, y + 14, w - 28, h - 28, { radius: 14, role: 'sketch' }); }
      }
      function foot(x, y, w) {
        var cur = y;
        if (c.features.length) { cur = b.chips(c.features, x, cur, w, { size: 19, fill: 'rgba(255,255,255,0.1)', color: '#fff', stroke: { color: 'rgba(255,255,255,0.28)', width: 1.5 }, maxRows: 2, padX: 16 }) + 20; }
        if (c.price) { var r = b.rect(x, cur, w, 10, LIME, { radius: 14, role: 'price-panel' }); var pb = b.priceBlock(x + 28, cur + 20, w - 56, { color: GREEN, lcolor: '#335a42', tcolor: '#1f4731', size: 62, fam: F.mont, weight: 800, lsize: 16, tsize: 21 }); r.h = pb - cur + 20; cur = r.y + r.h + 22; }
        if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#fff', lcolor: LIME, psize: 28, nsize: 26, nupper: true }); }
        return cur;
      }
      if (b.wide) {
        var colW = 760;
        b.stackMiddle(56, H - 56, function (y) { var q = head(M, y, colW, 140) + 26; return foot(M, q, colW); });
        mapPanel(M + colW + 60, 60, W - M - (M + colW + 60), H - 120);
      } else {
        var cur = head(M, 56, b.hasPhoto(0) && b.tall ? W - 2 * M - 250 : W - 2 * M, b.tall ? 150 : 120) + 26;
        if (b.hasPhoto(0) && b.tall) { b.photo(0, W - M - 230, 62, 230, 290, { radius: 18, stroke: { color: '#fff', width: 5 }, role: 'photo' }); }
        var ft = b.blockHeight(function (y) { return foot(M, y, W - 2 * M); });
        mapPanel(M, cur, W - 2 * M, max(240, H - 50 - ft - 24 - cur));
        foot(M, H - 50 - ft, W - 2 * M);
      }
    }
  });

  /* ====================================================================== */
  /* 10. Modern Glassmorphism                                                */
  /* ====================================================================== */
  T.register({
    id: 'glass', num: 10, name: 'Modern Glassmorphism',
    mood: 'The photograph fills the page; frosted-glass panels carry the details. Light, airy, contemporary.',
    swatch: ['#9fb6d8', '#ffffff', '#1d2a44'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['house', 'apartment', 'commercial'], purposes: ['sale', 'rent'], tone: 'modern' },
    art: { a: '#6f8fc0', b: '#2a3b66', glow: 'rgba(255,255,255,0.4)', shape: 'rgba(20,30,60,0.5)', lit: 'rgba(255,255,255,0.9)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, M = b.wide ? 60 : 48;
      b.rect(0, 0, W, H, '#1d2a44', { role: 'background' });
      b.photo(0, 0, 0, W, H, { role: 'photo' });
      b.rect(0, 0, W, H, b.grad(180, [[0, 'rgba(10,20,45,0.30)'], [0.5, 'rgba(10,20,45,0.05)'], [1, 'rgba(10,20,45,0.45)']]), { role: 'scrim' });
      var SH = { color: 'rgba(0,0,0,0.35)', blur: 10, y: 2 };
      var GL = { blur: 44, radius: 30, fill: 'rgba(14,24,50,0.46)', shadow: { color: 'rgba(0,0,0,0.28)', blur: 36, y: 14 } };

      function titlePanel(x, y, w) {
        var g = b.glass(x, y, w, 10, GL), cur = y + 30, ix = x + 36, iw = w - 72;
        if (c.purposeLabel) { var tw = b.measure(c.purposeLabel, { size: 18, weight: 800, fam: F.mont, upper: true, ls: 0.18 }) + 40; b.rect(ix, cur, tw, 42, '#ffffff', { radius: 21, role: 'badge' }); b.text(c.purposeLabel, { x: ix, y: cur, w: tw, h: 42, size: 18, weight: 800, fam: F.mont, color: '#1d2a44', upper: true, ls: 0.18, align: 'center', valign: 'middle', maxLines: 1, minSize: 11, role: 'purpose' }); cur += 42 + 16; }
        var t = b.text(c.title, { x: ix, y: cur, w: iw, size: b.wide ? 58 : 62, weight: 800, fam: F.mont, color: '#fff', lh: 1.08, maxLines: 2, minSize: 32, shadow: SH, role: 'title' }); cur = t.bottom + 8;
        var l = b.text(c.locationLine || c.cityLine, { x: ix, y: cur, w: iw, size: 22, weight: 500, color: '#f1f5ff', maxLines: 2, minSize: 13, shadow: SH, role: 'location' }); cur = l.bottom + 26;
        g.h = cur - y; return g.y + g.h;
      }
      function infoPanel(x, y, w) {
        var g = b.glass(x, y, w, 10, GL), cur = y + 28, ix = x + 36, iw = w - 72;
        if (c.specs.length) { cur = b.specRow(c.specs, ix, cur, iw, { max: 4, vsize: 40, vfam: F.mont, vweight: 800, vcolor: '#fff', lcolor: '#e6edff', lsize: 15, divider: 'rgba(255,255,255,0.4)' }) + 18; }
        if (c.price) {
          if (c.specs.length) { b.line(ix, cur, ix + iw, cur, 'rgba(255,255,255,0.4)', 2, { role: 'rule' }); cur += 18; }
          cur = b.priceBlock(ix, cur, iw, { color: '#fff', lcolor: '#e6edff', tcolor: '#f1f5ff', size: 62, fam: F.mont, weight: 800, lsize: 16, tsize: 22, shadow: SH }) + 18;
        }
        if (c.contact) { if (c.price || c.specs.length) { b.line(ix, cur, ix + iw, cur, 'rgba(255,255,255,0.4)', 2, { role: 'rule' }); cur += 16; } cur = b.contactBlock(ix, cur, iw, { color: '#fff', lcolor: '#dbe6ff', psize: 28, nsize: 26 }) + 4; }
        g.h = cur - y + 18; return g.y + g.h;
      }
      if (b.wide) {
        var w = 760;
        var th = b.blockHeight(function (y) { return titlePanel(M, y, w); }), ih = b.blockHeight(function (y) { return infoPanel(M, y, w); });
        var total = th + 24 + ih, top = max(M, (H - total) / 2);
        var end = titlePanel(M, top, w); infoPanel(M, end + 24, w);
      } else {
        titlePanel(M, M, W - 2 * M);
        var ih2 = b.blockHeight(function (y) { return infoPanel(M, y, W - 2 * M); });
        infoPanel(M, H - M - ih2, W - 2 * M);
      }
    }
  });

  /* ====================================================================== */
  /* 11. Elegant Dark Theme                                                  */
  /* ====================================================================== */
  T.register({
    id: 'dark-elegant', num: 11, name: 'Elegant Dark Theme',
    mood: 'Midnight blue, a glowing arch window and champagne lettering. Calm evening luxury.',
    swatch: ['#0d1630', '#d9bf8c', '#ffffff'],
    fonts: 'Cormorant Garamond + Inter',
    suits: { families: ['house', 'apartment'], purposes: ['sale', 'rent'], tone: 'luxury' },
    art: { a: '#25335f', b: '#0a1226', glow: 'rgba(217,191,140,0.35)', shape: 'rgba(3,7,18,0.6)', lit: 'rgba(240,215,160,0.92)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, CH = '#d9bf8c', CH2 = '#f0dcb0', M = b.wide ? 84 : 80;
      b.rect(0, 0, W, H, b.radial(0.5, 0.3, 0.9, [[0, '#1c2a55'], [0.6, '#0d1630'], [1, '#060a18']]), { role: 'background' });
      b.rect(26, 26, W - 52, H - 52, null, { stroke: { color: 'rgba(217,191,140,0.55)', width: 2 }, role: 'frame' });
      function orbs(x, y, w) {
        var n = min(c.specs.length, 4); if (!n) { return y; }
        var d = min(150, (w - (n - 1) * 20) / n), tot = n * d + (n - 1) * 20, sx = x + (w - tot) / 2, bottom = y;
        c.specs.slice(0, n).forEach(function (s, i) {
          var cx = sx + i * (d + 20);
          b.ellipse(cx, y, d, d, 'rgba(217,191,140,0.07)', { stroke: { color: CH, width: 2 }, role: 'orb' });
          var v = b.text(s.value, { x: cx + 10, y: y + d * 0.27, w: d - 20, size: d * 0.27, weight: 700, fam: F.serif, color: CH2, align: 'center', maxLines: 1, minSize: 12, role: 'spec-value' });
          b.text(s.label, { x: cx + 8, y: v.bottom + 2, w: d - 16, size: 14, weight: 500, color: '#aeb8d6', upper: true, ls: 0.14, align: 'center', maxLines: 1, minSize: 9, role: 'spec-label' });
          bottom = y + d;
        });
        return bottom;
      }
      function body(x, y, w, o) {
        var cur = y, al = 'center';
        if (c.purposeLabel) { var p = b.text(c.purposeLabel + '  ·  ' + c.cityLine.toUpperCase(), { x: x, y: cur, w: w, size: 19, weight: 600, color: CH, upper: true, ls: 0.3, align: al, maxLines: 1, minSize: 11, role: 'purpose' }); cur = p.bottom + 14; }
        var t = b.text(c.title, { x: x, y: cur, w: w, size: o.tsize, weight: 700, fam: F.corm, color: '#fff', align: al, lh: 1.04, maxLines: 2, minSize: 38, role: 'title' }); cur = t.bottom + 10;
        var l = b.text(c.locationLine || c.cityLine, { x: x, y: cur, w: w, size: 22, weight: 500, color: '#aeb8d6', upper: true, ls: 0.14, align: al, maxLines: 2, minSize: 13, role: 'location' }); cur = l.bottom + 26;
        cur = orbs(x, cur, w) + (c.specs.length ? 30 : 0);
        if (c.price) {
          b.line(x + w * 0.2, cur, x + w * 0.8, cur, 'rgba(217,191,140,0.6)', 1.5, { role: 'rule' }); cur += 22;
          cur = b.priceBlock(x, cur, w, { align: al, color: CH2, lcolor: '#aeb8d6', tcolor: '#d5dcf0', size: o.psize, fam: F.serif, lsize: 17, tsize: 22 }) + 20;
          b.line(x + w * 0.2, cur, x + w * 0.8, cur, 'rgba(217,191,140,0.6)', 1.5, { role: 'rule' }); cur += 22;
        }
        if (c.contact) { cur = b.contactBlock(x, cur, w, { align: al, color: '#fff', lcolor: CH, psize: 28, nsize: 28, nupper: true }); }
        return cur;
      }
      function archPhoto(x, y, w, h) {
        b.ellipse(x - 30, y - 10, w + 60, h + 40, b.radial(0.5, 0.5, 0.55, [[0, 'rgba(217,191,140,0.22)'], [1, 'rgba(217,191,140,0)']]), { role: 'glow' });
        var r = min(w / 2, h / 2);
        b.rect(x - 14, y - 14, w + 28, h + 28, null, { radius: [r + 14, r + 14, 18, 18], stroke: { color: CH, width: 2 }, role: 'frame' });
        b.photo(0, x, y, w, h, { radius: [r, r, 8, 8], role: 'photo' });
      }
      if (b.wide) {
        var pw = 700, ph = H - 2 * 96;
        archPhoto(W - M - pw, 96, pw, ph);
        var x = M, w = W - 2 * M - pw - 80;
        b.stackMiddle(70, H - 70, function (y) { return body(x, y, w, { tsize: 72, psize: 58 }); });
      } else {
        var fn = function (y) { return body(M, y, W - 2 * M, { tsize: b.tall ? 84 : 66, psize: b.tall ? 70 : 58 }); };
        var bh = b.blockHeight(fn);
        var ph2 = max(240, H - 80 - bh - 50 - 90);
        var pw2 = min(W - 2 * M - 80, b.tall ? 700 : 560);
        archPhoto((W - pw2) / 2, 96, pw2, ph2);
        fn(96 + ph2 + 50);
      }
    }
  });

  /* ====================================================================== */
  /* 12. Premium DHA Branding                                                */
  /* ====================================================================== */
  T.register({
    id: 'dha-brand', num: 12, name: 'Premium DHA Branding',
    mood: 'Deep green and gold with the phase and block as the headline. Built around the DHA address.',
    swatch: ['#0b5d3b', '#d8b45a', '#ffffff'],
    fonts: 'Montserrat + Inter',
    suits: { families: ['house', 'apartment', 'plot', 'commercial'], purposes: ['sale', 'rent'], tone: 'location' },
    art: { a: '#1a7a52', b: '#06301f', glow: 'rgba(216,180,90,0.3)', shape: 'rgba(2,28,17,0.55)', lit: 'rgba(240,210,130,0.9)', line: 'rgba(216,180,90,0.6)' },
    compose: function (b, c) {
      var W = b.w, H = b.h, GOLD = '#d8b45a', GOLD2 = '#f0d98c', M = b.wide ? 76 : 64;
      var goldFill = b.grad(120, [[0, '#f0d98c'], [0.5, '#d8b45a'], [1, '#b08a2e']]);
      b.rect(0, 0, W, H, b.grad(165, [[0, '#0e7048'], [1, '#05301f']]), { role: 'background' });
      b.ellipse(W - 420, -300, 760, 760, null, { stroke: { color: 'rgba(216,180,90,0.35)', width: 3 }, role: 'ornament' });
      b.ellipse(W - 360, -240, 640, 640, null, { stroke: { color: 'rgba(216,180,90,0.2)', width: 2 }, role: 'ornament' });
      var addr = c.phaseLabel ? c.phaseLabel : '';

      function brand(x, y, w, o) {
        var cur = y;
        var d = b.text('DHA', { x: x, y: cur, w: w, size: o.dsize, weight: 800, fam: F.mont, color: GOLD, lh: 1.0, ls: 0.04, maxLines: 1, minSize: 40, role: 'brand' }); cur = d.bottom;
        var lh = b.text('LAHORE', { x: x, y: cur + 4, w: w, size: o.dsize * 0.28, weight: 500, fam: F.mont, color: '#ffffff', ls: 0.5, maxLines: 1, minSize: 14, role: 'brand-sub' }); cur = lh.bottom + 16;
        if (c.locationShort) {
          var pb = b.text(c.phaseLabel || c.locationShort, { x: x, y: cur, w: w, size: o.psize, weight: 800, fam: F.mont, color: '#fff', upper: true, lh: 1.04, maxLines: 1, minSize: 24, role: 'location' }); cur = pb.bottom + 2;
          if (c.blockLabel) { var bl = b.text(c.blockLabel, { x: x, y: cur, w: w, size: o.psize * 0.62, weight: 700, fam: F.mont, color: GOLD2, upper: true, lh: 1.1, ls: 0.06, maxLines: 1, minSize: 16, role: 'location-block' }); cur = bl.bottom; }
          cur += 12;
          var rest = c.locationLine.replace(c.locationShort, '').replace(/^[,\s]+/, '');
          if (rest) { var rr = b.text(rest, { x: x, y: cur, w: w, size: 22, color: '#bfe0cf', maxLines: 1, minSize: 13, role: 'location-detail' }); cur = rr.bottom + 6; }
        } else if (c.locationLine) { var ll = b.text(c.locationLine, { x: x, y: cur, w: w, size: 28, weight: 600, color: '#fff', maxLines: 2, minSize: 14, role: 'location' }); cur = ll.bottom + 6; }
        return cur;
      }
      function details(x, y, w, o) {
        var cur = y;
        var t = b.text(c.title, { x: x, y: cur, w: w, size: o.tsize || 40, weight: 700, fam: F.mont, color: '#fff', lh: 1.12, maxLines: 2, minSize: 24, role: 'title' }); cur = t.bottom + 18;
        if (c.specs.length) { cur = b.specRow(c.specs, x, cur, w, { max: 4, vsize: 42, vfam: F.mont, vweight: 800, vcolor: '#fff', lcolor: GOLD2, lsize: 15, divider: 'rgba(216,180,90,0.5)' }) + 22; }
        if (c.contact) { cur = b.contactBlock(x, cur, w, { color: '#fff', lcolor: GOLD2, psize: 28, nsize: 26, nupper: true }); }
        return cur;
      }
      function ribbon(x, y, w) {
        var p = c.price; if (!p) { return null; }
        var r = b.rect(x, y, w, 10, goldFill, { radius: 16, role: 'price-panel', shadow: { color: 'rgba(0,0,0,0.4)', blur: 26, y: 12 } });
        var tp = b.text(c.purposeLabel, { x: x + 28, y: y + 16, w: w - 56, size: 17, weight: 800, fam: F.mont, color: '#14402b', upper: true, ls: 0.2, maxLines: 1, minSize: 10, role: 'purpose' });
        var pb = b.priceBlock(x + 28, tp.empty ? y + 18 : tp.bottom + 4, w - 56, { color: '#0a2a1a', label: false, tcolor: '#14402b', size: 60, fam: F.mont, weight: 800, tsize: 22 });
        r.h = pb - y + 20; return r;
      }
      if (b.wide) {
        var cw = 800;
        b.stackMiddle(56, H - 56, function (y) {
          var cur = brand(M, y, cw, { dsize: 170, psize: 62 }) + 22;
          if (c.purposeLabel && !c.price) { cur = b.text(c.purposeLabel, { x: M, y: cur, w: cw, size: 22, weight: 800, fam: F.mont, color: GOLD2, upper: true, ls: 0.2, maxLines: 1, minSize: 11, role: 'purpose' }).bottom + 14; }
          return details(M, cur, cw, { tsize: 38 });
        });
        var px = M + cw + 60, pw = W - M - px;
        var rb = c.price ? b.blockHeight(function (y) { var r = ribbon(0, y, min(560, pw - 60)); return r ? y + r.h : y; }) : 0;
        b.photo(0, px, 60, pw, H - 120, { radius: 32, stroke: { color: GOLD, width: 4 }, role: 'photo' });
        if (c.price) { ribbon(px + 30, H - 60 - rb + 36, min(560, pw - 60)); }
      } else {
        var cur2 = brand(M, 60, W - 2 * M, { dsize: b.tall ? 190 : 140, psize: b.tall ? 72 : 56 }) + 20;
        var rbh = c.price ? b.blockHeight(function (y) { var r = ribbon(0, y, W - 2 * M - 40); return r ? y + r.h : y; }) : 0;
        var dh = b.blockHeight(function (y) { return details(M, y, W - 2 * M, { tsize: b.tall ? 44 : 34 }); });
        var over = c.price ? 34 : 0;
        var ph = max(240, H - 48 - dh - 24 - over - cur2 - (c.price ? rbh - over : 0));
        b.photo(0, M, cur2, W - 2 * M, ph, { radius: 32, stroke: { color: GOLD, width: 4 }, role: 'photo' });
        var y2 = cur2 + ph;
        if (c.price) { ribbon(M + 20, y2 - 34, W - 2 * M - 40); y2 = y2 - 34 + rbh; }
        details(M, y2 + 24, W - 2 * M, { tsize: b.tall ? 44 : 34 });
      }
    }
  });
})();
