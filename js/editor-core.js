/* ==========================================================================
   DHA Estate Studio - editor-core.js
   The logic of the visual editor (Stage 10), kept free of any page code so it
   can be tested on its own: geometry (rotation, hit testing, resizing),
   alignment guides, alignment, layer order, undo/redo history, colours,
   creating new layers and saving/restoring an edited design.

   The editor edits the same scene elements the templates draw (see scene.js).
   No library: Fabric.js and Konva were evaluated and not needed, see
   OPEN_SOURCE_CREDITS.md.
   ========================================================================== */
(function (root) {
  'use strict';

  var DHA = (root.DHA = root.DHA || {});
  var E = {};
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function rad(deg) { return deg * Math.PI / 180; }
  E.MIN_SIZE = 8;

  /* ---------------- Fonts the editor offers (only the bundled ones) ---------------- */
  E.FONTS = [
    { id: 'sans', label: 'Inter', stack: '"Inter","Segoe UI",Arial,sans-serif', weights: [400, 500, 600, 700], italic: [] },
    { id: 'serif', label: 'Playfair Display', stack: '"DHA Digits","Playfair Display",Georgia,serif', weights: [600, 700], italic: [] },
    { id: 'mont', label: 'Montserrat', stack: '"Montserrat","Inter","Segoe UI",Arial,sans-serif', weights: [500, 700, 800], italic: [] },
    { id: 'corm', label: 'Cormorant Garamond', stack: '"DHA Digits","Cormorant Garamond",Georgia,serif', weights: [600, 700], italic: [600] }
  ];
  E.fontOf = function (family) {
    var f = String(family || '');
    for (var i = 0; i < E.FONTS.length; i++) { if (E.FONTS[i].stack === f) { return E.FONTS[i]; } }
    for (var j = 0; j < E.FONTS.length; j++) { if (f.indexOf(E.FONTS[j].label) > -1) { return E.FONTS[j]; } }
    return E.FONTS[0];
  };
  /* The nearest weight the chosen family really has (so the browser never fakes a bold). */
  E.nearestWeight = function (font, weight) {
    var best = font.weights[0], d = 1e9; weight = num(weight, 400);
    font.weights.forEach(function (w) { var k = Math.abs(w - weight); if (k < d) { d = k; best = w; } });
    return best;
  };

  /* ---------------- Cloning and ids ---------------- */
  var VOLATILE = { lay: 1, bottom: 1, inkBottom: 1 };
  E.cloneEl = function (el) { return JSON.parse(JSON.stringify(el, function (k, v) { return VOLATILE[k] ? undefined : v; })); };
  E.cloneAll = function (els) { return els.map(E.cloneEl); };
  var uidN = 0;
  E.uid = function (els) {
    var used = {}; (els || []).forEach(function (e) { used[e.id] = 1; });
    var id; do { id = 'u' + (++uidN).toString(36) + Math.floor(Math.random() * 1679616).toString(36); } while (used[id]);
    return id;
  };
  E.ensureIds = function (els) {
    var seen = {};
    els.forEach(function (e, i) {
      if (!e.id || seen[e.id]) { e.id = (e.type || 'el') + '-' + (i + 1) + '-' + (++uidN); }
      seen[e.id] = 1;
    });
    return els;
  };
  E.indexOf = function (els, id) { for (var i = 0; i < els.length; i++) { if (els[i].id === id) { return i; } } return -1; };

  /* ---------------- Geometry ---------------- */
  E.bounds = function (el) { return DHA.scene.bounds(el); };
  E.center = function (el) { var b = E.bounds(el); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
  E.rotatePoint = function (px, py, cx, cy, deg) {
    var a = rad(deg), c = Math.cos(a), s = Math.sin(a), dx = px - cx, dy = py - cy;
    return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
  };
  /* The four corners (clockwise from top-left) after rotation. */
  E.corners = function (el) {
    var b = E.bounds(el), r = num(el.rot, 0), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(function (p) { return E.rotatePoint(p[0], p[1], cx, cy, r); });
  };
  /* The smallest upright box around the rotated element. */
  E.aabb = function (el) {
    var c = E.corners(el), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    c.forEach(function (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  E.unionBox = function (boxes) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    boxes.forEach(function (b) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
    return boxes.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
  };
  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
    var qx = x1 + t * dx, qy = y1 + t * dy; return Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
  }
  /* Is the scene point inside the element? `slop` widens thin things (lines) in scene units. */
  E.hit = function (el, px, py, slop) {
    if (el.hidden) { return false; }
    slop = slop || 0;
    if (el.type === 'line') { return segDist(px, py, el.x1, el.y1, el.x2, el.y2) <= Math.max(num(el.width, 1) / 2, slop); }
    var b = E.bounds(el), c = { x: b.x + b.w / 2, y: b.y + b.h / 2 }, q = el.rot ? E.rotatePoint(px, py, c.x, c.y, -el.rot) : { x: px, y: py };
    var w = Math.max(b.w, slop * 2), h = Math.max(b.h, slop * 2), x = c.x - w / 2, y = c.y - h / 2;
    if (q.x < x || q.x > x + w || q.y < y || q.y > y + h) { return false; }
    if (el.type === 'ellipse') {
      var rx = w / 2, ry = h / 2, nx = (q.x - c.x) / rx, ny = (q.y - c.y) / ry; return nx * nx + ny * ny <= 1;
    }
    return true;
  };
  /* A layer that covers (nearly) the whole page is a background: it is chosen from the
     Layers list, so it never gets in the way of clicking what is on top of it. */
  E.isBackground = function (el, sc) {
    if (el.type === 'line') { return false; }
    var b = E.bounds(el);
    return b.w * b.h >= 0.85 * sc.w * sc.h && b.x <= sc.w * 0.05 && b.y <= sc.h * 0.05;
  };
  /* Topmost clickable layer at the point. Hidden, locked and background layers are skipped. */
  E.pick = function (sc, px, py, slop) {
    for (var i = sc.elements.length - 1; i >= 0; i--) {
      var el = sc.elements[i];
      if (el.hidden || el.locked || E.isBackground(el, sc)) { continue; }
      if ((el.opacity != null && num(el.opacity, 1) <= 0.01)) { continue; }
      if (E.hit(el, px, py, slop)) { return el; }
    }
    return null;
  };

  /* ---------------- Moving ---------------- */
  E.move = function (el, dx, dy) {
    if (el.type === 'line') { el.x1 += dx; el.x2 += dx; el.y1 += dy; el.y2 += dy; }
    else if (el.type === 'poly') { el.points = el.points.map(function (p) { return [p[0] + dx, p[1] + dy]; }); }
    else { el.x += dx; el.y += dy; }
    return el;
  };
  E.relayout = function (el) { if (el.type === 'text') { DHA.scene.layoutText(el); } return el; };

  /* Text keeps the size the user chose: it wraps to its width and grows downward instead of
     shrinking or being cut off. Returns the layout. */
  E.fitText = function (el) {
    var h = el.h; el.minSize = num(el.font.size, 24); el.maxLines = 0; el.h = null;
    var lay = DHA.scene.layoutText(el);
    if (h != null) {
      el.h = h >= lay.h - 0.5 ? h : Math.ceil(lay.h);
      lay = DHA.scene.layoutText(el);
    }
    return lay;
  };

  /* ---------------- Resizing ---------------- */
  /* handle: 'nw','n','ne','e','se','s','sw','w'. `p0` = the element as it was when the drag began
     (a clone), `pt` = pointer in scene units. Works for rotated elements. Returns the new geometry
     applied onto `el`. opts.ratio keeps the shape (corner handles). */
  E.HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  E.handlePoint = function (el, h) {
    var b = E.bounds(el), c = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    var fx = h.indexOf('w') > -1 ? 0 : h.indexOf('e') > -1 ? 1 : 0.5, fy = h.indexOf('n') > -1 ? 0 : h.indexOf('s') > -1 ? 1 : 0.5;
    return E.rotatePoint(b.x + b.w * fx, b.y + b.h * fy, c.x, c.y, num(el.rot, 0));
  };
  E.resize = function (el, p0, handle, pt, opts) {
    opts = opts || {};
    var b0 = E.bounds(p0), c0 = { x: b0.x + b0.w / 2, y: b0.y + b0.h / 2 }, rot = num(p0.rot, 0);
    var q = rot ? E.rotatePoint(pt.x, pt.y, c0.x, c0.y, -rot) : { x: pt.x, y: pt.y };
    var l = b0.x, r = b0.x + b0.w, t = b0.y, bt = b0.y + b0.h, min = E.MIN_SIZE;
    var isText = p0.type === 'text';
    if (handle.indexOf('w') > -1) { l = Math.min(q.x, r - min); }
    if (handle.indexOf('e') > -1) { r = Math.max(q.x, l + min); }
    if (handle.indexOf('n') > -1) { t = Math.min(q.y, bt - min); }
    if (handle.indexOf('s') > -1) { bt = Math.max(q.y, t + min); }
    if (opts.ratio && handle.length === 2 && b0.w > 0 && b0.h > 0) {
      var k = Math.max((r - l) / b0.w, (bt - t) / b0.h), nw = b0.w * k, nh = b0.h * k;
      if (handle.indexOf('w') > -1) { l = r - nw; } else { r = l + nw; }
      if (handle.indexOf('n') > -1) { t = bt - nh; } else { bt = t + nh; }
    }
    var nw2 = r - l, nh2 = bt - t;
    /* new centre in scene space */
    var lc = { x: (l + r) / 2, y: (t + bt) / 2 }, wc = rot ? E.rotatePoint(lc.x, lc.y, c0.x, c0.y, rot) : lc;
    if (el.type === 'line') { return el; }
    if (el.type === 'poly') {
      var sx = b0.w ? nw2 / b0.w : 1, sy = b0.h ? nh2 / b0.h : 1, nx = wc.x - nw2 / 2, ny = wc.y - nh2 / 2;
      el.points = p0.points.map(function (p) { return [nx + (p[0] - b0.x) * sx, ny + (p[1] - b0.y) * sy]; });
      return el;
    }
    if (isText) {
      /* Side handles change the width (the text re-wraps); corner handles scale the whole text. */
      var corner = handle.length === 2, factor = corner && b0.w > 0 ? nw2 / b0.w : 1;
      el.w = nw2;
      if (corner) { el.font.size = Math.max(6, Math.round(num(p0.font.size, 24) * factor * 10) / 10); }
      el.h = p0.h == null ? null : p0.h * factor;
      E.fitText(el);
      var bb = E.bounds(el);
      var left = handle.indexOf('w') > -1 ? b0.x + b0.w - nw2 : b0.x, top = handle.indexOf('n') > -1 ? b0.y + b0.h - bb.h : b0.y;
      var lc2 = { x: left + nw2 / 2, y: top + bb.h / 2 }, wc2 = rot ? E.rotatePoint(lc2.x, lc2.y, c0.x, c0.y, rot) : lc2;
      el.x = wc2.x - nw2 / 2; el.y = wc2.y - bb.h / 2;
      return el;
    }
    el.w = nw2; el.h = nh2; el.x = wc.x - nw2 / 2; el.y = wc.y - nh2 / 2;
    return el;
  };
  /* Rotation: the pointer's angle around the element's centre (0 = handle straight above). */
  E.rotateTo = function (el, p0, pt, snap) {
    var c = E.center(p0), deg = Math.atan2(pt.y - c.y, pt.x - c.x) * 180 / Math.PI + 90;
    deg = ((deg % 360) + 540) % 360 - 180;
    if (snap) { deg = Math.round(deg / 15) * 15; }
    else { var near = Math.round(deg / 45) * 45; if (Math.abs(deg - near) < 3) { deg = near; } }
    el.rot = Math.round(deg * 10) / 10; if (el.rot === 0) { delete el.rot; }
    return el;
  };
  /* Line end points are moved one at a time. which = 1 or 2. */
  E.moveLineEnd = function (el, which, pt) { el['x' + which] = pt.x; el['y' + which] = pt.y; return el; };

  /* ---------------- Alignment guides ---------------- */
  /* Snaps the box (scene units) being dragged to the page edges/centre and to the edges and
     centres of other layers. Returns { dx, dy, guides:[{axis:'x'|'y', pos}] } to add to the move. */
  E.snap = function (sc, movingIds, box, threshold) {
    var xs = [0, sc.w / 2, sc.w], ys = [0, sc.h / 2, sc.h];
    sc.elements.forEach(function (el) {
      if (movingIds.indexOf(el.id) > -1 || el.hidden || E.isBackground(el, sc)) { return; }
      var a = E.aabb(el); if (a.w <= 0 && a.h <= 0) { return; }
      xs.push(a.x, a.x + a.w / 2, a.x + a.w); ys.push(a.y, a.y + a.h / 2, a.y + a.h);
    });
    function best(own, cands) {
      var bd = threshold + 1, bv = null, pos = null;
      own.forEach(function (o) { cands.forEach(function (c) { var d = Math.abs(c - o); if (d < bd) { bd = d; bv = c - o; pos = c; } }); });
      return bd <= threshold ? { delta: bv, pos: pos } : null;
    }
    var bx = best([box.x, box.x + box.w / 2, box.x + box.w], xs), by = best([box.y, box.y + box.h / 2, box.y + box.h], ys);
    var guides = [];
    if (bx) { guides.push({ axis: 'x', pos: bx.pos }); }
    if (by) { guides.push({ axis: 'y', pos: by.pos }); }
    return { dx: bx ? bx.delta : 0, dy: by ? by.delta : 0, guides: guides };
  };

  /* Align the chosen layers: to the page when one is chosen, to each other when several are. */
  E.align = function (sc, ids, how) {
    var els = sc.elements.filter(function (e) { return ids.indexOf(e.id) > -1; });
    if (!els.length) { return false; }
    var ref = els.length === 1 ? { x: 0, y: 0, w: sc.w, h: sc.h } : E.unionBox(els.map(E.aabb)), moved = false;
    els.forEach(function (el) {
      var a = E.aabb(el), dx = 0, dy = 0;
      if (how === 'left') { dx = ref.x - a.x; } else if (how === 'center') { dx = ref.x + ref.w / 2 - (a.x + a.w / 2); } else if (how === 'right') { dx = ref.x + ref.w - (a.x + a.w); }
      else if (how === 'top') { dy = ref.y - a.y; } else if (how === 'middle') { dy = ref.y + ref.h / 2 - (a.y + a.h / 2); } else if (how === 'bottom') { dy = ref.y + ref.h - (a.y + a.h); }
      if (dx || dy) { E.move(el, dx, dy); moved = true; }
    });
    return moved;
  };

  /* ---------------- Layer order ---------------- */
  /* how: 'front' | 'forward' | 'backward' | 'back'. Several layers keep their relative order. */
  E.reorder = function (sc, ids, how) {
    var els = sc.elements, sel = els.filter(function (e) { return ids.indexOf(e.id) > -1; });
    if (!sel.length) { return false; }
    var before = els.map(function (e) { return e.id; }).join(','), rest = els.filter(function (e) { return ids.indexOf(e.id) < 0; }), out;
    if (how === 'front') { out = rest.concat(sel); }
    else if (how === 'back') { out = sel.concat(rest); }
    else {
      out = els.slice();
      var order = how === 'forward' ? sel.slice().reverse() : sel.slice();
      order.forEach(function (el) {
        var i = out.indexOf(el), j = how === 'forward' ? i + 1 : i - 1;
        if (j < 0 || j >= out.length || ids.indexOf(out[j].id) > -1) { return; }
        out.splice(i, 1); out.splice(j, 0, el);
      });
    }
    sc.elements = out;
    return out.map(function (e) { return e.id; }).join(',') !== before;
  };
  /* Moves one layer to a position in the list (used by dragging inside the Layers list). */
  E.moveTo = function (sc, id, index) {
    var i = E.indexOf(sc.elements, id); if (i < 0) { return false; }
    index = Math.max(0, Math.min(sc.elements.length - 1, index)); if (i === index) { return false; }
    var el = sc.elements.splice(i, 1)[0]; sc.elements.splice(index, 0, el); return true;
  };

  /* ---------------- Duplicate / delete ---------------- */
  E.duplicate = function (sc, ids, offset) {
    offset = offset == null ? 24 : offset;
    var made = [];
    sc.elements.slice().forEach(function (el) {
      if (ids.indexOf(el.id) < 0) { return; }
      var c = E.cloneEl(el); c.id = E.uid(sc.elements.concat(made)); delete c.locked;
      E.move(c, offset, offset); E.relayout(c); made.push(c);
      sc.elements.splice(E.indexOf(sc.elements, el.id) + 1, 0, c);
    });
    return made;
  };
  E.remove = function (sc, ids) {
    var n = sc.elements.length; sc.elements = sc.elements.filter(function (e) { return ids.indexOf(e.id) < 0; });
    return n - sc.elements.length;
  };

  /* ---------------- Names shown in the Layers list ---------------- */
  var ROLE_NAMES = {
    title: 'Title', location: 'Location', purpose: 'For sale / rent', price: 'Price', 'price-label': 'Price label', 'price-note': 'Price note',
    'price-panel': 'Price panel', dealer: 'Dealer name', phone: 'Phone', 'contact-label': 'Contact label', contact: 'Contact', 'spec-value': 'Fact', 'spec-label': 'Fact label',
    'spec-card': 'Fact card', photo: 'Photo', map: 'Block map', 'map-panel': 'Map panel', sketch: 'Plot sketch', background: 'Background', scrim: 'Shade', frame: 'Frame', rule: 'Rule line', divider: 'Divider',
    ornament: 'Decoration', shape: 'Shape', accent: 'Accent', ribbon: 'Ribbon', badge: 'Badge', brand: 'Brand', 'brand-sub': 'Brand line', footer: 'Footer', header: 'Header',
    'estate-bar': 'Brand bar', 'estate-accent': 'Brand accent line', 'estate-logo': 'Brand logo', 'estate-name': 'Estate name', 'estate-line': 'Brand line',
    chip: 'Tag', 'chip-text': 'Tag text', card: 'Card', glow: 'Glow', orb: 'Glow', tick: 'Tick', 'tick-dot': 'Dot', feature: 'Feature', subtitle: 'Subtitle', landmark: 'Landmark', 'location-detail': 'Location detail', 'location-block': 'Location block', row: 'Row'
  };
  E.layerName = function (el, sc) {
    if (el.name) { return String(el.name); }
    if (sc && E.isBackground(el, sc) && el.type !== 'image') { return 'Background'; }
    if (el.type === 'text') { var t = String(el.text || '').replace(/\s+/g, ' ').trim(); return t ? (t.length > 26 ? t.slice(0, 25) + '…' : t) : 'Text'; }
    if (el.type === 'image') {
      if (el.role === 'map' || el.src === 'map') { return 'Block map'; }
      if (el.logo) { return 'Logo'; }
      if (el.art) { return 'Placeholder drawing'; }
      return ROLE_NAMES[el.role] || 'Picture';
    }
    if (ROLE_NAMES[el.role]) { return ROLE_NAMES[el.role]; }
    return { rect: 'Rectangle', ellipse: 'Circle', line: 'Line', poly: 'Shape', glass: 'Glass panel' }[el.type] || 'Layer';
  };
  E.layerKind = function (el) { return { text: 'type', image: 'image', rect: 'square', ellipse: 'circle', line: 'minus', poly: 'hexagon', glass: 'layers' }[el.type] || 'layers'; };

  /* ---------------- Colours ---------------- */
  function hex2(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
  /* '#rgb' / '#rrggbb' / 'rgb()' / 'rgba()' -> { hex:'#rrggbb', a:0..1 }. Anything else (named colours) -> null. */
  E.parseColor = function (str) {
    if (typeof str !== 'string') { return null; }
    var s = str.trim(), m;
    if ((m = /^#([0-9a-f]{3})$/i.exec(s))) { var t = m[1]; return { hex: '#' + t[0] + t[0] + t[1] + t[1] + t[2] + t[2], a: 1 }; }
    if ((m = /^#([0-9a-f]{6})$/i.exec(s))) { return { hex: '#' + m[1].toLowerCase(), a: 1 }; }
    if ((m = /^#([0-9a-f]{8})$/i.exec(s))) { return { hex: '#' + m[1].slice(0, 6).toLowerCase(), a: Math.round(parseInt(m[1].slice(6), 16) / 255 * 100) / 100 }; }
    if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i.exec(s))) {
      var a = m[4] == null ? 1 : (/%$/.test(m[4]) ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
      return { hex: '#' + hex2(+m[1]) + hex2(+m[2]) + hex2(+m[3]), a: Math.max(0, Math.min(1, a)) };
    }
    return null;
  };
  E.makeColor = function (hex, a) {
    var p = E.parseColor(hex); if (!p) { return null; }
    a = a == null ? 1 : Math.max(0, Math.min(1, num(a, 1)));
    if (a >= 1) { return p.hex; }
    return 'rgba(' + parseInt(p.hex.slice(1, 3), 16) + ',' + parseInt(p.hex.slice(3, 5), 16) + ',' + parseInt(p.hex.slice(5, 7), 16) + ',' + (Math.round(a * 100) / 100) + ')';
  };

  /* ---------------- New layers ---------------- */
  E.newText = function (sc, text) {
    var w = Math.round(sc.w * 0.7), size = Math.round(sc.w * 0.06);
    var el = { id: E.uid(sc.elements), type: 'text', text: text || 'New text', x: Math.round((sc.w - w) / 2), y: Math.round(sc.h * 0.45), w: w, h: null,
      font: { family: E.FONTS[0].stack, size: size, weight: 700, style: 'normal' }, color: '#111111', align: 'center', valign: 'top', lh: 1.2, ls: 0, upper: false, maxLines: 0, minSize: size, shadow: null };
    E.fitText(el); return el;
  };
  E.newShape = function (sc, kind) {
    var id = E.uid(sc.elements), s = Math.round(Math.min(sc.w, sc.h) * 0.3), x = Math.round((sc.w - s) / 2), y = Math.round((sc.h - s) / 2);
    if (kind === 'line') { var l = Math.round(sc.w * 0.4); return { id: id, type: 'line', x1: Math.round((sc.w - l) / 2), y1: Math.round(sc.h / 2), x2: Math.round((sc.w + l) / 2), y2: Math.round(sc.h / 2), color: '#d4af37', width: 6, cap: 'round' }; }
    if (kind === 'ellipse') { return { id: id, type: 'ellipse', x: x, y: y, w: s, h: s, fill: '#d4af37' }; }
    return { id: id, type: 'rect', x: x, y: y, w: Math.round(s * 1.4), h: s, fill: '#d4af37', radius: 0 };
  };
  /* A picture layer. `src` is the key into the assets, `iw`/`ih` the picture's size. */
  E.newImage = function (sc, src, iw, ih, opts) {
    opts = opts || {};
    var maxW = sc.w * (opts.logo ? 0.3 : 0.7), maxH = sc.h * (opts.logo ? 0.15 : 0.5), k = Math.min(maxW / iw, maxH / ih), w = Math.round(iw * k), h = Math.round(ih * k);
    var el = { id: E.uid(sc.elements), type: 'image', src: src, x: Math.round((sc.w - w) / 2), y: Math.round((sc.h - h) / 2), w: w, h: h, fit: opts.logo ? 'contain' : 'cover', focal: [0.5, 0.5] };
    if (opts.logo) { el.logo = true; }
    if (opts.map) { el.role = 'map'; el.fit = 'contain'; el.bg = '#ffffff'; }
    return el;
  };
  /* The page background: the first layer that covers the page. */
  E.backgroundLayer = function (sc) {
    for (var i = 0; i < sc.elements.length; i++) { var e = sc.elements[i]; if (e.type === 'rect' && E.isBackground(e, sc)) { return e; } }
    return null;
  };
  E.addBackground = function (sc, color) {
    var el = { id: E.uid(sc.elements), type: 'rect', x: 0, y: 0, w: sc.w, h: sc.h, fill: color || '#ffffff', role: 'background' };
    sc.elements.unshift(el); return el;
  };

  /* ---------------- Undo / redo ---------------- */
  /* Snapshots of the whole layer list. Steps of the same kind made close together (typing,
     a slider) become one step. */
  function History(limit) { this.limit = limit || 100; this.stack = []; this.idx = -1; this.lastKey = ''; this.lastT = 0; }
  History.prototype.reset = function (els) { this.stack = [JSON.stringify(E.cloneAll(els))]; this.idx = 0; this.lastKey = ''; this.lastT = 0; };
  History.prototype.record = function (els, key, now) {
    var json = JSON.stringify(E.cloneAll(els)); now = now == null ? Date.now() : now;
    if (json === this.stack[this.idx]) { return false; }
    if (key && key === this.lastKey && now - this.lastT < 900 && this.idx > 0) { this.stack[this.idx] = json; this.lastT = now; return true; }
    this.stack = this.stack.slice(0, this.idx + 1); this.stack.push(json);
    if (this.stack.length > this.limit) { this.stack.shift(); }
    this.idx = this.stack.length - 1; this.lastKey = key || ''; this.lastT = now; return true;
  };
  History.prototype.canUndo = function () { return this.idx > 0; };
  History.prototype.canRedo = function () { return this.idx < this.stack.length - 1; };
  History.prototype.undo = function () { if (!this.canUndo()) { return null; } this.idx--; this.lastKey = ''; return JSON.parse(this.stack[this.idx]); };
  History.prototype.redo = function () { if (!this.canRedo()) { return null; } this.idx++; this.lastKey = ''; return JSON.parse(this.stack[this.idx]); };
  E.History = History;

  /* ---------------- Saving and restoring an edited design ---------------- */
  /* A plain, storable copy of the design's layers. Placeholder drawings are described (not stored
     as pictures) so they can be redrawn identically. */
  E.serialise = function (sc, meta) {
    meta = meta || {};
    var els = E.cloneAll(sc.elements);
    els.forEach(function (el) {
      if (el.type === 'image' && el.art) { el.artSpec = el.artSpec || meta.artSpec || null; }
    });
    return { v: 1, w: sc.w, h: sc.h, style: sc.style, format: sc.format, elements: els, savedAt: Date.now() };
  };
  /* Validates a stored edit. Returns the edit or null. Never throws on damaged data. */
  E.validEdits = function (ed) {
    if (!ed || ed.v !== 1 || !Array.isArray(ed.elements) || !(ed.w > 0) || !(ed.h > 0)) { return null; }
    var types = { rect: 1, ellipse: 1, line: 1, poly: 1, image: 1, glass: 1, text: 1 };
    for (var i = 0; i < ed.elements.length; i++) {
      var e = ed.elements[i];
      if (!e || !types[e.type]) { return null; }
      if (e.type === 'text' && (!e.font || typeof e.font !== 'object')) { return null; }
      if (e.type === 'poly' && !Array.isArray(e.points)) { return null; }
    }
    return ed;
  };

  DHA.editorCore = E;
  if (typeof module !== 'undefined' && module.exports) { module.exports = E; }
})(typeof window !== 'undefined' ? window : globalThis);
