/* ==========================================================================
   DHA Estate Studio - crop.js
   The block-cropping editor (Stage 5): open a map, zoom, pan, draw a rectangle
   around a block by hand, preview it, and save it under a DHA phase and block.

   Nothing here recognises or guesses anything on the map. The rectangle is
   whatever the user draws. It is stored as fractions of the page.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var C = function () { return DHA.mapsCore; };
  var esc = function (s) { return DHA.esc(s); };

  var active = null;   // the editor currently on screen, so its resources can be released

  function disposeActive() {
    if (active) { var a = active; active = null; a.dispose(); }
  }
  window.addEventListener('hashchange', function () {
    // the router swaps the page content right after this event; release once the old view is gone
    setTimeout(function () { if (active && !document.body.contains(active.root)) { disposeActive(); } }, 60);
  });

  function errText(err, fallback) { return (err && err.userMessage) || fallback || DHA.dbMessages.unknown; }

  var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

  DHA.views.mapEditor = function (root, mapId, startRegionId) {
    disposeActive();
    var thumbUrls = [];
    var S = {
      map: null, blob: null, pdf: null, src: null, page: 1,
      view: { scale: 1, tx: 0, ty: 0 }, fitScale: 1,
      sel: null, editingId: null, tool: 'select', saved: [], busy: false, drawQueued: false, space: false
    };
    var me = {
      root: root,
      dispose: function () {
        if (S.src) { S.src.close(); S.src = null; }
        if (S.pdf) { S.pdf.destroy(); S.pdf = null; }
        thumbUrls.forEach(function (u) { URL.revokeObjectURL(u); }); thumbUrls = [];
        if (ro) { ro.disconnect(); }
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('keydown', onKeyDownWin);
      }
    };
    var ro = null;
    active = me;

    root.innerHTML = '<div class="muted" style="padding:24px 0">Opening map…</div>';

    function fail(err) {
      if (err && err.name === 'RenderingCancelledException') { return; }   // the user left while a page was drawing: nothing to report
      if (window.console && !(err && err.userMessage)) { console.error('[DHA] Crop editor failed:', err); }
      root.innerHTML = '<div class="card card-pad"><h1 class="card-title" id="viewTitle" tabindex="-1">This map could not be opened</h1>' +
        '<p class="muted" style="margin-top:6px">' + esc(errText(err, 'Something went wrong while opening the map.')) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" data-go="maps">Back to the library</button></div>';
    }

    /* start() runs at the very end of this function, after every variable below exists */
    function start() {
    return DHA.maps.get(mapId).then(function (map) {
      if (!map) { throw { userMessage: 'That map no longer exists. It may have been deleted.' }; }
      S.map = map;
      return DHA.maps.getFile(mapId);
    }).then(function (blob) {
      if (!blob) { throw { userMessage: 'The stored file for this map is missing. Delete the entry and add the map again.' }; }
      S.blob = blob;
      return S.map.kind === 'pdf' ? C().openPdf(blob).then(function (pdf) { S.pdf = pdf; }) : null;
    }).then(function () {
      build();
      return Promise.all([loadSource(), loadSaved()]);
    }).then(function () {
      if (startRegionId) {
        var r = S.saved.filter(function (x) { return x.id === startRegionId; })[0];
        if (r) { editRegion(r.id); }
      }
    }).catch(fail);
    }

    /* ---------------- layout ---------------- */
    var el = {};
    function build() {
      var m = S.map;
      var phaseOpts = '<option value="">Choose a phase…</option>' + C().PHASES.map(function (p) {
        return '<option value="' + p + '"' + (m.phase === p ? ' selected' : '') + '>DHA Phase ' + p + '</option>';
      }).join('') + '<option value="other"' + (m.phase === 'other' ? ' selected' : '') + '>Other DHA extension</option>';
      var letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(function (c) { return '<option value="' + c + '">'; }).join('');
      var pageSel = m.pageCount > 1
        ? '<label class="crop-page"><span class="sr-only">PDF page</span><select class="input" id="cropPage" aria-label="PDF page">' +
          Array.apply(null, { length: m.pageCount }).map(function (_, i) { return '<option value="' + (i + 1) + '">Page ' + (i + 1) + ' of ' + m.pageCount + '</option>'; }).join('') +
          '</select></label>' : '';

      root.innerHTML =
        '<div class="create-head"><div><div class="eyebrow">Crop blocks</div>' +
        '<h1 id="viewTitle" tabindex="-1">' + esc(m.name) + '</h1>' +
        '<p>Draw a rectangle around a block, give it a phase and a block name, and save it. It is then found automatically whenever you advertise a property in that block.</p></div>' +
        '<button type="button" class="btn btn-outline" data-go="maps">' + DHA.icon('chevron-left', 18) + 'Back to the library</button></div>' +

        '<div class="crop-layout">' +
        '<section class="card crop-stage-card" aria-label="Map">' +
          '<div class="crop-toolbar" role="toolbar" aria-label="Map tools">' +
            '<div class="seg" role="group" aria-label="Tool">' +
              '<button type="button" class="seg-btn is-on" data-tool="select" aria-pressed="true">' + DHA.icon('crop', 16) + 'Select area</button>' +
              '<button type="button" class="seg-btn" data-tool="pan" aria-pressed="false">' + DHA.icon('hand', 16) + 'Move map</button>' +
            '</div>' +
            '<div class="seg" role="group" aria-label="Zoom">' +
              '<button type="button" class="seg-btn" id="zOut" aria-label="Zoom out">' + DHA.icon('minus', 16) + '</button>' +
              '<span class="seg-label" id="zLabel" aria-live="off">100%</span>' +
              '<button type="button" class="seg-btn" id="zIn" aria-label="Zoom in">' + DHA.icon('plus', 16) + '</button>' +
              '<button type="button" class="seg-btn" id="zFit">Fit</button>' +
              '<button type="button" class="seg-btn" id="zFull" title="Show at the map\'s own resolution">100%</button>' +
            '</div>' + pageSel +
          '</div>' +
          '<div class="crop-stage" id="cropStage">' +
            '<canvas id="cropCanvas" tabindex="0" role="application" aria-label="Map. Drag to select a block. Arrow keys move the selection, Shift and arrow keys resize it, plus and minus zoom."></canvas>' +
            '<div class="crop-loading" id="cropLoading">Drawing the map…</div>' +
          '</div>' +
          '<p class="crop-hint">Drag on the map to draw a rectangle. Scroll or pinch to zoom. Hold <kbd>Space</kbd> or choose <b>Move map</b> to pan. With the map focused: arrow keys move the selection, <kbd>Shift</kbd> + arrows resize it, <kbd>+</kbd> <kbd>&minus;</kbd> zoom, <kbd>0</kbd> fits, <kbd>Esc</kbd> clears.</p>' +
          (m.kind === 'pdf' ? '<p class="crop-hint">This PDF is shown here at up to ' + C().EDITOR_PDF_SIDE + ' pixels. Saved regions are redrawn sharply from the original PDF.</p>' : '') +
        '</section>' +

        '<aside class="crop-side">' +
          '<section class="card card-pad" aria-labelledby="selTitle">' +
            '<h2 class="card-title" id="selTitle">Selected region</h2>' +
            '<div class="crop-live" id="cropLive"><canvas id="liveCanvas" width="10" height="10" aria-hidden="true"></canvas><div class="crop-live-empty" id="liveEmpty">Nothing selected yet.</div></div>' +
            '<p class="field-msg" id="selInfo" role="status" aria-live="polite">Draw a rectangle on the map.</p>' +
            '<button type="button" class="btn btn-outline btn-sm" id="btnSharp" disabled>' + DHA.icon('eye', 16) + 'Preview at full quality</button>' +
            '<form id="regionForm" class="crop-form" novalidate>' +
              '<div class="field"><label for="rfPhase">DHA phase <span class="req">*</span></label><select class="input" id="rfPhase">' + phaseOpts + '</select><div class="field-msg" id="mPhase"></div></div>' +
              '<div class="field"><label for="rfBlock">Block <span class="req">*</span></label>' +
                '<input class="input" id="rfBlock" list="rfBlocks" maxlength="30" autocomplete="off" placeholder="e.g. B"><datalist id="rfBlocks">' + letters + '</datalist>' +
                '<div class="field-msg" id="mBlock"></div></div>' +
              '<div class="field"><label for="rfName">Name <span class="muted">(optional)</span></label>' +
                '<input class="input" id="rfName" maxlength="120" autocomplete="off" placeholder="Filled in for you"><div class="field-msg" id="mName"></div></div>' +
              '<div class="crop-form-actions">' +
                '<button type="submit" class="btn btn-gold" id="btnSave">' + DHA.icon('circle-check', 18) + '<span id="btnSaveText">Save region</span></button>' +
                '<button type="button" class="btn btn-ghost" id="btnCancelEdit" hidden>Cancel editing</button>' +
              '</div>' +
            '</form>' +
          '</section>' +
          '<section class="card card-pad" aria-labelledby="savedTitle">' +
            '<h2 class="card-title" id="savedTitle">Saved on this map</h2>' +
            '<div id="savedList" class="crop-saved"></div>' +
          '</section>' +
        '</aside></div>';

      ['cropStage', 'cropCanvas', 'cropLoading', 'liveCanvas', 'liveEmpty', 'selInfo', 'btnSharp', 'regionForm', 'rfPhase', 'rfBlock', 'rfName',
        'btnSave', 'btnSaveText', 'btnCancelEdit', 'savedList', 'zLabel', 'mPhase', 'mBlock', 'mName'].forEach(function (k) { el[k] = DHA.$('#' + k, root); });
      el.ctx = el.cropCanvas.getContext('2d');

      wire();
      ro = typeof ResizeObserver === 'function' ? new ResizeObserver(function () { resizeCanvas(); }) : null;
      if (ro) { ro.observe(el.cropStage); }
      resizeCanvas();
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('keydown', onKeyDownWin);
    }

    /* ---------------- source ---------------- */
    function loadSource() {
      el.cropLoading.hidden = false;
      if (S.src) { S.src.close(); S.src = null; }
      return C().loadEditorSource(S.map.kind, S.blob, S.pdf, S.page).then(function (src) {
        S.src = src;
        el.cropLoading.hidden = true;
        fit();
        schedule();
      }, function (err) {
        el.cropLoading.textContent = errText(err, 'The map could not be drawn.');
        throw err;
      });
    }

    /* ---------------- canvas, view, drawing ---------------- */
    var dpr = 1, cw = 0, ch = 0;
    function resizeCanvas() {
      var r = el.cropStage.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      var nw = Math.max(200, Math.floor(r.width)), nh = Math.max(200, Math.floor(r.height));
      var first = !cw;
      cw = nw; ch = nh;
      el.cropCanvas.width = Math.round(cw * dpr); el.cropCanvas.height = Math.round(ch * dpr);
      el.cropCanvas.style.width = cw + 'px'; el.cropCanvas.style.height = ch + 'px';
      if (S.src && first) { fit(); }
      schedule();
    }

    function fit() {
      if (!S.src) { return; }
      var s = Math.min(cw / S.src.width, ch / S.src.height) * 0.96;
      S.fitScale = s;
      S.view.scale = s;
      S.view.tx = (cw - S.src.width * s) / 2;
      S.view.ty = (ch - S.src.height * s) / 2;
      zoomLabel();
    }
    function minScale() { return S.fitScale * 0.4; }
    function maxScale() { return Math.max(24, S.fitScale * 12); }
    function clampPan() {
      var v = S.view, w = S.src.width * v.scale, h = S.src.height * v.scale, keep = 80;
      v.tx = Math.min(cw - keep, Math.max(keep - w, v.tx));
      v.ty = Math.min(ch - keep, Math.max(keep - h, v.ty));
    }
    function zoomAt(newScale, px, py) {
      if (!S.src) { return; }
      var v = S.view;
      newScale = Math.min(maxScale(), Math.max(minScale(), newScale));
      var sx = (px - v.tx) / v.scale, sy = (py - v.ty) / v.scale;
      v.scale = newScale; v.tx = px - sx * newScale; v.ty = py - sy * newScale;
      clampPan(); zoomLabel(); schedule();
    }
    function zoomLabel() {
      // 100% means one map pixel per screen pixel
      el.zLabel.textContent = Math.round(S.view.scale * 100) + '%';
    }

    function toNorm(px, py) { return { x: (px - S.view.tx) / (S.src.width * S.view.scale), y: (py - S.view.ty) / (S.src.height * S.view.scale) }; }
    function toScreen(nx, ny) { return { x: S.view.tx + nx * S.src.width * S.view.scale, y: S.view.ty + ny * S.src.height * S.view.scale }; }
    function selScreen() {
      var a = toScreen(S.sel.x, S.sel.y), b = toScreen(S.sel.x + S.sel.w, S.sel.y + S.sel.h);
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    }

    function schedule() {
      if (S.drawQueued) { return; }
      S.drawQueued = true;
      requestAnimationFrame(function () { S.drawQueued = false; draw(); });
    }

    function pickLevel(scale) {
      var lv = S.src.levels, best = lv[0];
      for (var i = 0; i < lv.length; i++) { if (lv[i].scale >= scale) { best = lv[i]; } }
      return best;
    }

    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    function handleSize() { return coarse ? 16 : 10; }
    function handlePoints(r) {
      var cx = r.x + r.w / 2, cy = r.y + r.h / 2, x2 = r.x + r.w, y2 = r.y + r.h;
      return { nw: [r.x, r.y], n: [cx, r.y], ne: [x2, r.y], e: [x2, cy], se: [x2, y2], s: [cx, y2], sw: [r.x, y2], w: [r.x, cy] };
    }

    function draw() {
      if (!S.src || !cw) { return; }
      var ctx = el.ctx, v = S.view;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      var W = S.src.width, H = S.src.height;
      var x0 = Math.max(0, -v.tx / v.scale), y0 = Math.max(0, -v.ty / v.scale);
      var x1 = Math.min(W, (cw - v.tx) / v.scale), y1 = Math.min(H, (ch - v.ty) / v.scale);
      if (x1 > x0 && y1 > y0) {
        var lvl = pickLevel(v.scale);
        ctx.imageSmoothingEnabled = v.scale < 3;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(lvl.img, x0 * lvl.scale, y0 * lvl.scale, (x1 - x0) * lvl.scale, (y1 - y0) * lvl.scale,
          v.tx + x0 * v.scale, v.ty + y0 * v.scale, (x1 - x0) * v.scale, (y1 - y0) * v.scale);
      }
      if (S.sel) {
        var r = selScreen();
        var mx = v.tx, my = v.ty, mw = W * v.scale, mh = H * v.scale;
        ctx.save();
        ctx.fillStyle = 'rgba(8, 14, 30, 0.55)';
        ctx.beginPath();
        ctx.rect(mx, my, mw, mh); ctx.rect(r.x, r.y, r.w, r.h);
        ctx.fill('evenodd');
        ctx.restore();
        ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff'; ctx.strokeRect(r.x, r.y, r.w, r.h);
        ctx.lineWidth = 1.5; ctx.strokeStyle = '#c79a3b'; ctx.strokeRect(r.x, r.y, r.w, r.h);
        var hs = handleSize(), pts = handlePoints(r);
        HANDLES.forEach(function (k) {
          var p = pts[k];
          ctx.fillStyle = '#fff'; ctx.strokeStyle = '#a97c25'; ctx.lineWidth = 1.5;
          ctx.fillRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs); ctx.strokeRect(p[0] - hs / 2, p[1] - hs / 2, hs, hs);
        });
      }
    }

    /* ---------------- selection ---------------- */
    function setSel(rect) {
      S.sel = rect ? C().normalizeRect(rect) : null;
      updateSelUi();
      schedule();
    }

    function describe() {
      if (!S.sel) { return 'Draw a rectangle on the map.'; }
      var m = S.map, pct = function (n) { return Math.round(n * 1000) / 10; };
      var span = pct(S.sel.w) + '% by ' + pct(S.sel.h) + '% of the map';
      if (m.kind === 'pdf') {
        var inch = function (pt) { return Math.round(pt / 72 * 10) / 10; };
        return span + ', about ' + inch(m.width * S.sel.w) + ' × ' + inch(m.height * S.sel.h) + ' in on the page.';
      }
      var px = C().regionPixels(S.sel, m.width, m.height);
      return span + ', ' + px.w + ' × ' + px.h + ' pixels in the original.';
    }

    function updateSelUi() {
      el.selInfo.textContent = describe();
      el.btnSharp.disabled = !S.sel;
      var lc = el.liveCanvas;
      if (!S.sel || !S.src) { lc.hidden = true; el.liveEmpty.hidden = false; return; }
      var px = C().regionPixels(S.sel, S.src.width, S.src.height);
      var k = Math.min(1, 320 / Math.max(px.w, px.h));
      lc.width = Math.max(1, Math.round(px.w * k)); lc.height = Math.max(1, Math.round(px.h * k));
      var x = lc.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, lc.width, lc.height);
      x.imageSmoothingQuality = 'high';
      var lvl = pickLevel(k);
      x.drawImage(lvl.img, px.x * lvl.scale, px.y * lvl.scale, px.w * lvl.scale, px.h * lvl.scale, 0, 0, lc.width, lc.height);
      lc.hidden = false; el.liveEmpty.hidden = true;
    }

    /* ---------------- pointer handling ---------------- */
    var pointers = {};
    var drag = null;       // { mode, ... }
    var pinch = null;

    function local(e) { var r = el.cropCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

    function hitHandle(p) {
      if (!S.sel) { return null; }
      var r = selScreen(), pts = handlePoints(r), hit = handleSize() * 0.9 + (coarse ? 6 : 2);
      for (var i = 0; i < HANDLES.length; i++) {
        var q = pts[HANDLES[i]];
        if (Math.abs(p.x - q[0]) <= hit && Math.abs(p.y - q[1]) <= hit) { return HANDLES[i]; }
      }
      return null;
    }
    function inSel(p) {
      if (!S.sel) { return false; }
      var r = selScreen();
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }
    var CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
    function setCursor(c) { el.cropCanvas.style.cursor = c; }

    function startPinch() {
      var ids = Object.keys(pointers);
      var a = pointers[ids[0]], b = pointers[ids[1]];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      drag = null;
    }

    function onDown(e) {
      if (!S.src) { return; }
      el.cropCanvas.focus({ preventScroll: true });
      var p = local(e);
      pointers[e.pointerId] = p;
      try { el.cropCanvas.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (Object.keys(pointers).length === 2) { startPinch(); return; }
      if (Object.keys(pointers).length > 2) { return; }
      e.preventDefault();
      var panning = e.button === 1 || S.tool === 'pan' || S.space;
      if (panning) { drag = { mode: 'pan', sx: p.x, sy: p.y, tx: S.view.tx, ty: S.view.ty }; setCursor('grabbing'); return; }
      var h = hitHandle(p);
      if (h) { drag = { mode: 'resize', handle: h }; return; }
      if (inSel(p)) { var n = toNorm(p.x, p.y); drag = { mode: 'move', n0: n, r0: { x: S.sel.x, y: S.sel.y, w: S.sel.w, h: S.sel.h } }; setCursor('move'); return; }
      var n0 = toNorm(p.x, p.y);
      drag = { mode: 'new', n0: { x: C().clamp01(n0.x), y: C().clamp01(n0.y) }, sx: p.x, sy: p.y, moved: false };
    }

    function onMove(e) {
      var p = local(e);
      if (pointers[e.pointerId]) { pointers[e.pointerId] = p; }
      if (pinch && Object.keys(pointers).length >= 2) {
        var ids = Object.keys(pointers), a = pointers[ids[0]], b = pointers[ids[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        if (pinch.dist > 0 && d > 0) { zoomAt(S.view.scale * d / pinch.dist, cx, cy); }
        S.view.tx += cx - pinch.cx; S.view.ty += cy - pinch.cy; clampPan();
        pinch.dist = d; pinch.cx = cx; pinch.cy = cy; schedule();
        return;
      }
      if (!drag) {
        if (S.tool === 'pan' || S.space) { setCursor('grab'); }
        else { var h = hitHandle(p); setCursor(h ? CURSORS[h] : inSel(p) ? 'move' : 'crosshair'); }
        return;
      }
      var n = toNorm(p.x, p.y);
      if (drag.mode === 'pan') {
        S.view.tx = drag.tx + (p.x - drag.sx); S.view.ty = drag.ty + (p.y - drag.sy);
        clampPan(); schedule();
      } else if (drag.mode === 'new') {
        if (!drag.moved && Math.hypot(p.x - drag.sx, p.y - drag.sy) < 4) { return; }
        drag.moved = true;
        var r = C().rectFromPoints(drag.n0.x, drag.n0.y, n.x, n.y);
        S.sel = r.w > 0 && r.h > 0 ? r : S.sel;
        updateSelUi(); schedule();
      } else if (drag.mode === 'move') {
        var dx = n.x - drag.n0.x, dy = n.y - drag.n0.y, r0 = drag.r0;
        S.sel = { x: Math.min(1 - r0.w, Math.max(0, r0.x + dx)), y: Math.min(1 - r0.h, Math.max(0, r0.y + dy)), w: r0.w, h: r0.h };
        updateSelUi(); schedule();
      } else if (drag.mode === 'resize') {
        var l = S.sel.x, t = S.sel.y, rr = S.sel.x + S.sel.w, b2 = S.sel.y + S.sel.h, hd = drag.handle;
        if (hd.indexOf('w') > -1) { l = n.x; }
        if (hd.indexOf('e') > -1) { rr = n.x; }
        if (hd.indexOf('n') > -1) { t = n.y; }
        if (hd.indexOf('s') > -1) { b2 = n.y; }
        var nr = C().rectFromPoints(l, t, rr, b2);
        if (nr.w > 0 && nr.h > 0) { S.sel = nr; updateSelUi(); schedule(); }
      }
    }

    function onUp(e) {
      delete pointers[e.pointerId];
      try { el.cropCanvas.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (pinch) { if (Object.keys(pointers).length < 2) { pinch = null; } return; }
      if (!drag) { return; }
      var d = drag; drag = null;
      setCursor(S.tool === 'pan' || S.space ? 'grab' : 'crosshair');
      if (d.mode === 'new') {
        if (!d.moved) { S.sel = null; }          // a plain click on the map clears the selection
        else {
          var sel = S.sel && C().normalizeRect(S.sel);
          var big = sel && sel.w * S.src.width * S.view.scale >= 12 && sel.h * S.src.height * S.view.scale >= 12;
          if (!big) { S.sel = null; }             // too small to be a block
        }
      }
      if (S.sel) { S.sel = C().normalizeRect(S.sel); }
      updateSelUi(); schedule();
    }

    function onWheel(e) {
      if (!S.src) { return; }
      e.preventDefault();
      var p = local(e);
      var delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(S.view.scale * Math.exp(-delta * 0.0016), p.x, p.y);
    }

    function nudge(dx, dy, resize) {
      if (!S.sel) { return false; }
      var step = 0.0025 * (S.view.scale > 0 ? Math.max(0.4, S.fitScale / S.view.scale) : 1);
      var r = { x: S.sel.x, y: S.sel.y, w: S.sel.w, h: S.sel.h };
      if (resize) { r.w += dx * step; r.h += dy * step; }
      else { r.x += dx * step; r.y += dy * step; }
      r.w = Math.max(C().MIN_RECT, Math.min(1, r.w)); r.h = Math.max(C().MIN_RECT, Math.min(1, r.h));
      r.x = Math.min(1 - r.w, Math.max(0, r.x)); r.y = Math.min(1 - r.h, Math.max(0, r.y));
      setSel(r);
      return true;
    }

    function onKey(e) {
      if (!S.src) { return; }
      var k = e.key, used = true;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        var dx = k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, dy = k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0;
        var mult = e.altKey ? 1 : 4;
        if (S.sel) { nudge(dx * mult, dy * mult, e.shiftKey); }
        else { S.view.tx -= dx * 60; S.view.ty -= dy * 60; clampPan(); schedule(); }
      } else if (k === '+' || k === '=') { zoomAt(S.view.scale * 1.25, cw / 2, ch / 2); }
      else if (k === '-' || k === '_') { zoomAt(S.view.scale / 1.25, cw / 2, ch / 2); }
      else if (k === '0') { fit(); schedule(); }
      else if (k === 'Escape') { if (S.sel) { setSel(null); } else { used = false; } }
      else { used = false; }
      if (used) { e.preventDefault(); }
    }

    function onKeyDownWin(e) {
      if (e.code === 'Space' && !S.space) {
        var t = e.target, tag = t && t.tagName;
        if (t === el.cropCanvas || (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && tag !== 'BUTTON')) {
          if (t === el.cropCanvas) { e.preventDefault(); }
          S.space = true; setCursor('grab');
        }
      }
    }
    function onKeyUp(e) { if (e.code === 'Space') { S.space = false; setCursor(S.tool === 'pan' ? 'grab' : 'crosshair'); } }

    function setTool(t) {
      S.tool = t;
      DHA.$$('[data-tool]', root).forEach(function (b) {
        var on = b.getAttribute('data-tool') === t;
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      setCursor(t === 'pan' ? 'grab' : 'crosshair');
    }

    /* ---------------- saved regions ---------------- */
    function loadSaved() {
      return DHA.regions.listByMap(S.map.id).then(function (rows) { S.saved = rows; renderSaved(); }, function (err) {
        el.savedList.innerHTML = '<p class="muted">' + esc(errText(err)) + '</p>';
      });
    }

    function renderSaved() {
      thumbUrls.forEach(function (u) { URL.revokeObjectURL(u); }); thumbUrls = [];
      if (!S.saved.length) {
        el.savedList.innerHTML = '<p class="muted" style="font-size:13.5px">No blocks saved from this map yet. Draw a rectangle, choose the phase and block, and save.</p>';
        return;
      }
      el.savedList.innerHTML = S.saved.map(function (r) {
        var u = r.thumb ? URL.createObjectURL(r.thumb) : ''; if (u) { thumbUrls.push(u); }
        var editing = S.editingId === r.id;
        return '<div class="crop-saved-item' + (editing ? ' is-editing' : '') + '">' +
          (u ? '<img src="' + u + '" alt="" width="' + (r.thumbWidth || 96) + '" height="' + (r.thumbHeight || 72) + '">' : '<span class="crop-saved-noimg"></span>') +
          '<div class="crop-saved-main"><b>' + esc(C().phaseLabel(r.phase).replace('Phase ', 'DHA Phase ')) + ' · ' + esc(r.blockLabel || C().blockLabel(r.block)) + '</b>' +
          '<span class="muted">' + esc(r.name) + (S.map.pageCount > 1 ? ' · page ' + r.page : '') + '</span>' +
          '<div class="crop-saved-actions">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-edit="' + esc(r.id) + '">' + DHA.icon('pencil', 14) + 'Edit</button>' +
            '<button type="button" class="btn btn-ghost btn-sm danger-text" data-del="' + esc(r.id) + '">' + DHA.icon('trash-2', 14) + 'Delete</button>' +
          '</div></div></div>';
      }).join('');
    }

    function focusRect(rect) {
      // zoom and centre so the rectangle fills most of the stage
      var W = S.src.width, H = S.src.height;
      var s = Math.min(cw / (rect.w * W), ch / (rect.h * H)) * 0.7;
      s = Math.min(maxScale(), Math.max(minScale(), Math.min(s, Math.max(S.fitScale * 6, 1))));
      S.view.scale = s;
      S.view.tx = cw / 2 - (rect.x + rect.w / 2) * W * s;
      S.view.ty = ch / 2 - (rect.y + rect.h / 2) * H * s;
      clampPan(); zoomLabel(); schedule();
    }

    function editRegion(id) {
      var r = S.saved.filter(function (x) { return x.id === id; })[0];
      if (!r) { return; }
      var go = function () {
        S.editingId = r.id;
        el.rfPhase.value = r.phase; el.rfBlock.value = r.block; el.rfName.value = r.name;
        setSel(r.rect); focusRect(r.rect);
        el.btnSaveText.textContent = 'Update region'; el.btnCancelEdit.hidden = false;
        renderSaved();
        el.regionForm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      };
      if (r.page !== S.page) { S.page = r.page; DHA.$('#cropPage', root).value = String(r.page); S.sel = null; loadSource().then(go); } else { go(); }
    }

    function stopEditing(clearSel) {
      S.editingId = null;
      el.btnSaveText.textContent = 'Save region'; el.btnCancelEdit.hidden = true;
      el.rfBlock.value = ''; el.rfName.value = '';
      if (clearSel) { setSel(null); }
      renderSaved();
    }

    function showMsg(name, text) {
      var m = el['m' + name]; if (!m) { return; }
      m.textContent = text || ''; m.className = 'field-msg' + (text ? ' is-error' : '');
      var input = name === 'Phase' ? el.rfPhase : name === 'Block' ? el.rfBlock : el.rfName;
      input.closest('.field').classList.toggle('is-invalid', !!text);
    }

    function onSubmit(e) {
      e.preventDefault();
      if (S.busy) { return; }
      showMsg('Phase', ''); showMsg('Block', '');
      var phase = el.rfPhase.value, block = el.rfBlock.value, bad = null;
      if (!C().cleanPhase(phase)) { showMsg('Phase', 'Choose the DHA phase.'); bad = bad || el.rfPhase; }
      if (!C().blockKey(block)) { showMsg('Block', 'Enter the block, for example B.'); bad = bad || el.rfBlock; }
      if (!S.sel) { el.selInfo.textContent = 'Draw a rectangle on the map first.'; bad = bad || el.cropCanvas; }
      if (bad) { bad.focus(); return; }

      var input = { id: S.editingId, mapId: S.map.id, page: S.page, phase: phase, block: block, name: el.rfName.value, rect: S.sel };
      S.busy = true; el.btnSave.disabled = true;
      var label = C().blockLabel(block);
      DHA.regions.conflict(phase, block, S.editingId).then(function (other) {
        if (!other) { return DHA.regions.save(input); }
        return DHA.maps.get(other.mapId).then(function (om) {
          return DHA.confirm({
            title: 'Replace the saved ' + label + ' region?',
            message: C().phaseLabel(phase).replace('Phase ', 'DHA Phase ') + ', ' + label + ' already has a saved region ("' + other.name + '"' + (om ? ', from ' + om.name : '') +
              '). Replacing it deletes the old region, and new advertisements will use this one. Existing advertisements are not changed.',
            confirmText: 'Replace region', cancelText: 'Keep the old one', danger: true
          });
        }).then(function (ok) {
          if (!ok) { return null; }
          return DHA.regions.saveReplacing(input, other.id);
        });
      }).then(function (rec) {
        if (!rec) { return; }
        DHA.toast(S.editingId ? 'Region updated' : 'Region saved', C().phaseLabel(rec.phase).replace('Phase ', 'DHA Phase ') + ', ' + rec.blockLabel + '.', 'success');
        S.editingId = null;
        el.btnSaveText.textContent = 'Save region'; el.btnCancelEdit.hidden = true;
        el.rfBlock.value = ''; el.rfName.value = '';
        setSel(null);
        return loadSaved();
      }).catch(function (err) {
        DHA.toast('Could not save the region', errText(err), 'error');
      }).then(function () { S.busy = false; el.btnSave.disabled = false; });
    }

    function sharpPreview() {
      if (!S.sel) { return; }
      var rect = S.sel;
      el.btnSharp.disabled = true;
      var src = { kind: S.map.kind, blob: S.blob, page: S.page, pdf: S.pdf, bitmap: S.map.kind === 'image' ? S.src.levels[0].img : null };
      C().renderRegion(src, rect, 1600).then(function (canvas) {
        var d = document.createElement('dialog');
        d.className = 'dialog dialog-wide';
        d.innerHTML = '<div class="dialog-body map-prev"><div class="map-prev-head"><div><h2 class="dialog-title">Region preview</h2>' +
          '<p class="card-sub">Drawn from the original file at ' + canvas.width + ' × ' + canvas.height + ' pixels. ' + esc(describe()) + '</p></div>' +
          '<button type="button" class="icon-btn" data-close aria-label="Close preview">' + DHA.icon('x', 20) + '</button></div>' +
          '<div class="map-prev-stage" id="sharpStage"></div></div>';
        document.body.appendChild(d);
        canvas.className = 'map-prev-img';
        canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Preview of the selected region');
        DHA.$('#sharpStage', d).appendChild(canvas);
        d.addEventListener('close', function () { if (d.parentNode) { d.parentNode.removeChild(d); } });
        d.addEventListener('mousedown', function (ev) { if (ev.target === d) { d.close(); } });
        DHA.$('[data-close]', d).addEventListener('click', function () { d.close(); });
        d.showModal();
      }).catch(function (err) { DHA.toast('Preview failed', errText(err), 'error'); })
        .then(function () { el.btnSharp.disabled = !S.sel; });
    }

    /* ---------------- events ---------------- */
    function wire() {
      var cv = el.cropCanvas;
      cv.addEventListener('pointerdown', onDown);
      cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerup', onUp);
      cv.addEventListener('pointercancel', onUp);
      cv.addEventListener('wheel', onWheel, { passive: false });
      cv.addEventListener('keydown', onKey);
      cv.addEventListener('dblclick', function () { fit(); schedule(); });
      cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      setCursor('crosshair');

      DHA.$$('[data-tool]', root).forEach(function (b) { b.addEventListener('click', function () { setTool(b.getAttribute('data-tool')); }); });
      DHA.$('#zIn', root).addEventListener('click', function () { zoomAt(S.view.scale * 1.25, cw / 2, ch / 2); });
      DHA.$('#zOut', root).addEventListener('click', function () { zoomAt(S.view.scale / 1.25, cw / 2, ch / 2); });
      DHA.$('#zFit', root).addEventListener('click', function () { fit(); schedule(); });
      DHA.$('#zFull', root).addEventListener('click', function () { zoomAt(1, cw / 2, ch / 2); });
      var pageSel = DHA.$('#cropPage', root);
      if (pageSel) {
        pageSel.addEventListener('change', function () {
          S.page = parseInt(pageSel.value, 10) || 1; S.sel = null; updateSelUi();
          loadSource().catch(function (err) { DHA.toast('Could not draw this page', errText(err), 'error'); });
        });
      }
      el.regionForm.addEventListener('submit', onSubmit);
      el.btnSharp.addEventListener('click', sharpPreview);
      el.btnCancelEdit.addEventListener('click', function () { stopEditing(true); });
      el.rfPhase.addEventListener('change', function () { showMsg('Phase', ''); });
      el.rfBlock.addEventListener('input', function () { showMsg('Block', ''); });
      el.savedList.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-edit],[data-del]') : null;
        if (!b) { return; }
        if (b.hasAttribute('data-edit')) { editRegion(b.getAttribute('data-edit')); return; }
        var id = b.getAttribute('data-del');
        var r = S.saved.filter(function (x) { return x.id === id; })[0];
        if (!r) { return; }
        DHA.confirm({
          title: 'Delete this region?',
          message: C().phaseLabel(r.phase).replace('Phase ', 'DHA Phase ') + ', ' + (r.blockLabel || C().blockLabel(r.block)) + ' ("' + r.name + '") will be removed. ' +
            'The map itself is kept. New advertisements will no longer find a map for this block until you save another region. Existing advertisements are not changed.',
          confirmText: 'Delete region', cancelText: 'Keep it', danger: true
        }).then(function (ok) {
          if (!ok) { return; }
          return DHA.regions.remove(id).then(function () {
            if (S.editingId === id) { stopEditing(true); }
            DHA.toast('Region deleted', '', 'success');
            return loadSaved();
          }, function (err) { DHA.toast('Could not delete', errText(err), 'error'); });
        });
      });
    }

    return start();
  };
})();
