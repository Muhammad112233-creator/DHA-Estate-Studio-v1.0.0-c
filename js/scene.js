/* ==========================================================================
   DHA Estate Studio - scene.js
   The drawing engine behind every advertisement (Stage 7).

   An advertisement is a SCENE: a plain list of elements with exact positions
   (rect, ellipse, line, poly, image, glass, text). The same scene is drawn
   small for a gallery preview and large for export, and the Stage 10 editor
   edits these same elements.

   Text is laid out with real measurements: it wraps to its box, shrinks (down
   to a minimum) to fit, and ends with an ellipsis rather than spill out or
   overlap anything. Canvas 2D only: no WebGL, no external libraries.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var scene = {};

  /* ---------------- Fonts ---------------- */
  var FONT_LOADS = [
    '400 20px "Inter"', '500 20px "Inter"', '600 20px "Inter"', '700 20px "Inter"',
    '600 20px "Playfair Display"', '700 20px "Playfair Display"',
    '500 20px "Montserrat"', '700 20px "Montserrat"', '800 20px "Montserrat"',
    '600 20px "Cormorant Garamond"', '700 20px "Cormorant Garamond"', 'italic 600 20px "Cormorant Garamond"',
    '700 20px "DHA Digits"'
  ];
  var fontsPromise = null;
  scene.ensureFonts = function () {
    if (fontsPromise) { return fontsPromise; }
    if (!root.document || !root.document.fonts || !root.document.fonts.load) { return (fontsPromise = Promise.resolve([])); }
    fontsPromise = Promise.all(FONT_LOADS.map(function (f) {
      return root.document.fonts.load(f, 'AaBb 0123456789 Rs.').catch(function () { return []; });
    })).then(function () { return root.document.fonts.ready; }).then(function () { return true; });
    return fontsPromise;
  };

  /* ---------------- Small helpers ---------------- */
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function fontString(f, size) {
    return (f.style === 'italic' ? 'italic ' : '') + (f.weight || 400) + ' ' + (size || f.size) + 'px ' + f.family;
  }

  var measureCtx = null;
  function mctx() {
    if (!measureCtx) {
      var c = root.document ? root.document.createElement('canvas') : null;
      measureCtx = c ? c.getContext('2d') : null;
    }
    return measureCtx;
  }
  scene.measureContext = mctx;

  /* ---------------- Text layout ---------------- */
  function setFont(ctx, el, size) {
    ctx.font = fontString(el.font, size);
    if ('letterSpacing' in ctx) { ctx.letterSpacing = (el.ls ? el.ls * size : 0) + 'px'; }
  }
  function width(ctx, s) { return ctx.measureText(s).width; }

  function wrap(ctx, text, maxW) {
    var out = [];
    String(text).split(/\n/).forEach(function (para) {
      var words = para.split(/\s+/).filter(Boolean), line = '';
      if (!words.length) { out.push(''); return; }
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (width(ctx, t) <= maxW || !line) { line = t; } else { out.push(line); line = w; }
      });
      out.push(line);
    });
    return out;
  }
  function ellipsize(ctx, line, maxW) {
    if (width(ctx, line) <= maxW) { return line; }
    var s = line.replace(/\s+$/, '');
    while (s.length > 1 && width(ctx, s + '…') > maxW) { s = s.slice(0, -1).replace(/\s+$/, ''); }
    return s + '…';
  }

  /* Lays out el.text inside el.w (and el.h when given). Result is stored on el.lay:
     { size, lines[], lh, w (widest line), h (block height), x, y (top-left of the ink box), fitted } */
  scene.layoutText = function (el, ctx) {
    ctx = ctx || mctx();
    var text = el.upper ? String(el.text == null ? '' : el.text).toUpperCase() : String(el.text == null ? '' : el.text);
    var boxW = Math.max(1, num(el.w, 100)), boxH = el.h == null ? Infinity : num(el.h, Infinity);
    var size = num(el.font.size, 24), minSize = Math.min(size, num(el.minSize, size * 0.55));
    var lhk = num(el.lh, 1.2), maxLines = el.maxLines || Infinity;
    var lines, lh, ok;
    for (;;) {
      setFont(ctx, el, size);
      lines = wrap(ctx, text, boxW);
      lh = size * lhk;
      var widest = 0; lines.forEach(function (l) { widest = Math.max(widest, width(ctx, l)); });
      ok = lines.length <= maxLines && lines.length * lh <= boxH + 0.5 && widest <= boxW + 0.5;
      if (ok || size <= minSize) { break; }
      size = Math.max(minSize, Math.floor(size * 0.94 * 10) / 10);
    }
    var fitted = ok;
    if (!ok) {   // still too big at the smallest size: keep what fits and end with an ellipsis
      var fit = Math.max(1, Math.min(maxLines, isFinite(boxH) ? Math.floor((boxH + 0.5) / lh) : Infinity, lines.length));
      var cut = lines.length > fit;
      lines = lines.slice(0, fit);
      if (cut && lines.length) { lines[lines.length - 1] = lines[lines.length - 1].replace(/[\s.,;:]+$/, '') + '…'; }
      lines = lines.map(function (l) { return ellipsize(ctx, l, boxW); });
    }
    var w = 0; lines.forEach(function (l) { w = Math.max(w, width(ctx, l)); });
    var h = lines.length * lh;
    var x = el.align === 'center' ? el.x + (boxW - w) / 2 : el.align === 'right' ? el.x + boxW - w : el.x;
    var avail = isFinite(boxH) ? boxH : h;
    var y = el.valign === 'middle' ? el.y + (avail - h) / 2 : el.valign === 'bottom' ? el.y + avail - h : el.y;
    el.lay = { size: size, lines: lines, lh: lh, w: w, h: h, x: x, y: y, fitted: fitted };
    return el.lay;
  };

  /* ---------------- Paths and fills ---------------- */
  function radii(r, w, h) {
    var m = Math.min(w, h) / 2;
    if (Array.isArray(r)) { return r.map(function (v) { return Math.max(0, Math.min(num(v, 0), m)); }); }
    r = Math.max(0, Math.min(num(r, 0), m)); return [r, r, r, r];
  }
  function roundPath(ctx, x, y, w, h, r) {
    var q = radii(r, w, h);
    ctx.beginPath();
    ctx.moveTo(x + q[0], y);
    ctx.lineTo(x + w - q[1], y); ctx.arcTo(x + w, y, x + w, y + q[1], q[1]);
    ctx.lineTo(x + w, y + h - q[2]); ctx.arcTo(x + w, y + h, x + w - q[2], y + h, q[2]);
    ctx.lineTo(x + q[3], y + h); ctx.arcTo(x, y + h, x, y + h - q[3], q[3]);
    ctx.lineTo(x, y + q[0]); ctx.arcTo(x, y, x + q[0], y, q[0]);
    ctx.closePath();
  }
  function paint(ctx, fill, x, y, w, h) {
    if (!fill) { return null; }
    if (typeof fill === 'string') { return fill; }
    var g;
    if (fill.type === 'radial') {
      var cx = x + w * num(fill.cx, 0.5), cy = y + h * num(fill.cy, 0.5), r = Math.max(w, h) * num(fill.r, 0.7);
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    } else {
      var a = (num(fill.angle, 180) - 90) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
      var len = Math.abs(w * dx) + Math.abs(h * dy), mx = x + w / 2, my = y + h / 2;
      g = ctx.createLinearGradient(mx - dx * len / 2, my - dy * len / 2, mx + dx * len / 2, my + dy * len / 2);
    }
    (fill.stops || []).forEach(function (s) { try { g.addColorStop(Math.max(0, Math.min(1, s[0])), s[1]); } catch (e) { /* bad colour: skip the stop */ } });
    return g;
  }
  function applyShadow(ctx, sh, k) {
    if (!sh) { return; }
    ctx.shadowColor = sh.color || 'rgba(0,0,0,0.3)'; ctx.shadowBlur = num(sh.blur, 0) * k;
    ctx.shadowOffsetX = num(sh.x, 0) * k; ctx.shadowOffsetY = num(sh.y, 0) * k;
  }
  function clearShadow(ctx) { ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }

  /* ---------------- Images ---------------- */
  /* Where a source of size iw x ih lands inside the box. */
  scene.fitRect = function (iw, ih, x, y, w, h, fit, focal) {
    if (fit === 'contain') {
      var s = Math.min(w / iw, h / ih), dw = iw * s, dh = ih * s;
      return { sx: 0, sy: 0, sw: iw, sh: ih, dx: x + (w - dw) / 2, dy: y + (h - dh) / 2, dw: dw, dh: dh };
    }
    var k = Math.max(w / iw, h / ih), sw = w / k, sh = h / k;
    var fx = Math.max(0, Math.min(1, num(focal && focal[0], 0.5))), fy = Math.max(0, Math.min(1, num(focal && focal[1], 0.5)));
    return { sx: (iw - sw) * fx, sy: (ih - sh) * fy, sw: sw, sh: sh, dx: x, dy: y, dw: w, dh: h };
  };

  function drawPin(ctx, px, py, r, color) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = r * 0.5; ctx.shadowOffsetY = r * 0.2;
    ctx.fillStyle = color || '#d32f2f';
    ctx.beginPath();                                    // teardrop pin, tip at (px, py)
    ctx.moveTo(px, py);
    ctx.bezierCurveTo(px - r * 1.1, py - r * 1.15, px - r * 1.05, py - r * 2.75, px, py - r * 2.75);
    ctx.bezierCurveTo(px + r * 1.05, py - r * 2.75, px + r * 1.1, py - r * 1.15, px, py);
    ctx.closePath(); ctx.fill();
    ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py - r * 1.75, r * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* ---------------- Drawing ---------------- */
  function drawElement(ctx, el, assets, k, state) {
    var op = el.opacity == null ? 1 : num(el.opacity, 1);
    if (op <= 0 || el.hidden) { return; }
    ctx.save();
    ctx.globalAlpha = op;
    var type = el.type;
    if (el.rot) {   // rotation (degrees) about the middle of the element's box (set by the Stage 10 editor)
      var rb = scene.bounds(el), rcx = rb.x + rb.w / 2, rcy = rb.y + rb.h / 2;
      ctx.translate(rcx, rcy); ctx.rotate(num(el.rot, 0) * Math.PI / 180); ctx.translate(-rcx, -rcy);
    }

    if (type === 'rect' || type === 'ellipse') {
      var f = paint(ctx, el.fill, el.x, el.y, el.w, el.h);
      applyShadow(ctx, el.shadow, k);
      if (type === 'ellipse') { ctx.beginPath(); ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, el.w / 2, el.h / 2, 0, 0, Math.PI * 2); }
      else { roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); }
      if (f) { ctx.fillStyle = f; ctx.fill(); }
      clearShadow(ctx);
      if (el.stroke && el.stroke.width) { ctx.strokeStyle = el.stroke.color || '#000'; ctx.lineWidth = el.stroke.width; ctx.stroke(); }
    } else if (type === 'line') {
      ctx.strokeStyle = el.color || '#000'; ctx.lineWidth = num(el.width, 1); ctx.lineCap = el.cap || 'butt';
      if (el.dash) { ctx.setLineDash(el.dash); }
      ctx.beginPath(); ctx.moveTo(el.x1, el.y1); ctx.lineTo(el.x2, el.y2); ctx.stroke();
    } else if (type === 'poly') {
      var bb = el.points.reduce(function (a, p) { return { x0: Math.min(a.x0, p[0]), y0: Math.min(a.y0, p[1]), x1: Math.max(a.x1, p[0]), y1: Math.max(a.y1, p[1]) }; }, { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
      var pf = paint(ctx, el.fill, bb.x0, bb.y0, bb.x1 - bb.x0, bb.y1 - bb.y0);
      applyShadow(ctx, el.shadow, k);
      ctx.beginPath(); el.points.forEach(function (p, i) { if (i) { ctx.lineTo(p[0], p[1]); } else { ctx.moveTo(p[0], p[1]); } }); ctx.closePath();
      if (pf) { ctx.fillStyle = pf; ctx.fill(); }
      clearShadow(ctx);
      if (el.stroke && el.stroke.width) { ctx.strokeStyle = el.stroke.color; ctx.lineWidth = el.stroke.width; ctx.stroke(); }
    } else if (type === 'image') {
      var src = assets && assets[el.src];
      var iw = src && (src.width || src.naturalWidth), ih = src && (src.height || src.naturalHeight);
      if (!src || !iw || !ih) { ctx.restore(); return; }
      if (el.shadow) {   // shadow needs a filled shape to cast from
        applyShadow(ctx, el.shadow, k); ctx.fillStyle = el.bg || '#fff'; roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.fill(); clearShadow(ctx);
      }
      ctx.save();
      roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.clip();
      if (el.bg) { ctx.fillStyle = el.bg; ctx.fillRect(el.x, el.y, el.w, el.h); }
      var r = scene.fitRect(iw, ih, el.x, el.y, el.w, el.h, el.fit || 'cover', el.focal);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      if (el.blur && 'filter' in ctx) { ctx.filter = 'blur(' + (el.blur * k) + 'px)'; }
      ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, r.dx, r.dy, r.dw, r.dh);
      if ('filter' in ctx) { ctx.filter = 'none'; }
      if (el.tint) { ctx.fillStyle = paint(ctx, el.tint, el.x, el.y, el.w, el.h); ctx.fillRect(el.x, el.y, el.w, el.h); }
      if (el.marker) {
        var mx = r.dx + el.marker.x * r.dw, my = r.dy + el.marker.y * r.dh, pr = Math.max(10, Math.min(el.w, el.h) * 0.035);
        drawPin(ctx, mx, my, pr, el.marker.color);
      }
      ctx.restore();
      if (el.stroke && el.stroke.width) { ctx.strokeStyle = el.stroke.color; ctx.lineWidth = el.stroke.width; roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.stroke(); }
    } else if (type === 'glass') {
      if (state.snapshot) {
        if (el.shadow) { applyShadow(ctx, el.shadow, k); ctx.fillStyle = 'rgba(0,0,0,0.01)'; roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.fill(); clearShadow(ctx); }
        ctx.save();
        roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.clip();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if ('filter' in ctx) { ctx.filter = 'blur(' + (num(el.blur, 16) * k) + 'px)'; }
        ctx.drawImage(state.snapshot(), 0, 0);
        if ('filter' in ctx) { ctx.filter = 'none'; }
        ctx.restore();
      }
      if (el.fill) { ctx.fillStyle = paint(ctx, el.fill, el.x, el.y, el.w, el.h); roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.fill(); }
      if (el.stroke && el.stroke.width) { ctx.strokeStyle = el.stroke.color; ctx.lineWidth = el.stroke.width; roundPath(ctx, el.x, el.y, el.w, el.h, el.radius || 0); ctx.stroke(); }
    } else if (type === 'text') {
      var lay = el.lay || scene.layoutText(el, ctx);
      setFont(ctx, el, lay.size);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = el.color || '#000';
      applyShadow(ctx, el.shadow, k);
      var asc = lay.size * (el.baseline == null ? 0.04 : el.baseline);
      lay.lines.forEach(function (line, i) {
        var lw = width(ctx, line);
        var lx = el.align === 'center' ? el.x + (num(el.w, 0) - lw) / 2 : el.align === 'right' ? el.x + num(el.w, 0) - lw : el.x;
        ctx.fillText(line, lx, lay.y + i * lay.lh + lay.lh / 2 + asc);
      });
      clearShadow(ctx);
      if ('letterSpacing' in ctx) { ctx.letterSpacing = '0px'; }
    }
    ctx.restore();
  }

  /* The un-rotated box an element occupies: { x, y, w, h }. Text uses its laid-out height when it has none. */
  scene.bounds = function (el) {
    if (el.type === 'line') { return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) }; }
    if (el.type === 'poly') {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      (el.points || []).forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
      return x0 > x1 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
    if (el.type === 'text') {
      var lay = el.lay || scene.layoutText(el);
      return { x: num(el.x, 0), y: num(el.y, 0), w: num(el.w, lay.w), h: el.h == null ? lay.h : num(el.h, lay.h) };
    }
    return { x: num(el.x, 0), y: num(el.y, 0), w: num(el.w, 0), h: num(el.h, 0) };
  };

  /* Draws the scene onto `canvas`, scaled so the scene's width fills the canvas. */
  scene.render = function (sc, assets, canvas) {
    var ctx = canvas.getContext('2d');
    var k = canvas.width / sc.w;
    if (sc.assets) { assets = Object.assign({}, sc.assets, assets || {}); }   // artwork generated with the scene
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var snap = null;
    var state = {
      snapshot: function () {                    // a copy of everything drawn so far, for frosted glass
        if (!snap) { snap = root.document.createElement('canvas'); snap.width = canvas.width; snap.height = canvas.height; }
        var c = snap.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, snap.width, snap.height); c.drawImage(canvas, 0, 0);
        return snap;
      }
    };
    sc.elements.forEach(function (el) {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      try { drawElement(ctx, el, assets, k, state); }
      catch (err) { if (root.console) { root.console.error('[DHA] Could not draw element ' + (el.id || el.type) + ':', err); } }
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (snap) { snap.width = 0; }
    return canvas;
  };

  /* A new canvas holding the scene at `width` pixels wide (height follows the scene's shape). */
  scene.toCanvas = function (sc, assets, width) {
    var c = root.document.createElement('canvas');
    c.width = Math.max(1, Math.round(width)); c.height = Math.max(1, Math.round(width * sc.h / sc.w));
    return scene.render(sc, assets, c);
  };

  /* The ink boxes of every text element, for overlap and bounds checks. */
  scene.textBoxes = function (sc) {
    return sc.elements.filter(function (e) { return e.type === 'text' && e.lay && e.lay.lines.length && !e.hidden; }).map(function (e) {
      return { id: e.id || e.role, role: e.role, x0: e.lay.x, y0: e.lay.y, x1: e.lay.x + e.lay.w, y1: e.lay.y + e.lay.h, size: e.lay.size, fitted: e.lay.fitted, text: e.lay.lines.join(' ') };
    });
  };

  scene.num = num;
  scene.fontString = fontString;
  DHA.scene = scene;
  if (typeof module !== 'undefined' && module.exports) { module.exports = scene; }
})(typeof window !== 'undefined' ? window : globalThis);
