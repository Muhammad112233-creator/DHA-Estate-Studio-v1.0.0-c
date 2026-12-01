/* ==========================================================================
   DHA Estate Studio - editor.js
   The Design Editor (Stage 10): change a chosen design by hand before export.

   It edits the scene layers directly (see scene.js and editor-core.js):
   move, resize, rotate, text, fonts, colours, opacity, order, duplicate,
   delete, add shapes / pictures / logo / block map, zoom, pan, alignment guides,
   undo and redo. "Save" keeps the layers with the chosen design (ads store);
   unsaved work is also kept as a draft on this device.

   Not done here (honest limits are in the README): text is edited in the
   side panel, not by typing on the canvas; there is no box-selection (use
   Shift-click or Ctrl+A); guides appear while moving, not while resizing.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  var esc = function (s) { return DHA.esc(s); };
  var E = function () { return DHA.editorCore; };
  var T = function () { return DHA.templates; };
  var ZMIN = 0.08, ZMAX = 3, MAX_BITMAP = 2200, DRAFT = 'editor.draft.';

  function r1(v) { return Math.round(v * 10) / 10; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function fmtTime(t) { try { return new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } }

  /* Any CSS colour -> { hex, a } (named colours are resolved by the browser). */
  var normCtx = null;
  function toColor(str) {
    var p = E().parseColor(str); if (p) { return p; }
    try {
      if (!normCtx) { normCtx = document.createElement('canvas').getContext('2d'); }
      normCtx.fillStyle = '#000000'; normCtx.fillStyle = String(str || '#000000');
      return E().parseColor(normCtx.fillStyle) || { hex: '#000000', a: 1 };
    } catch (e) { return { hex: '#000000', a: 1 }; }
  }

  DHA.views.editor = function (root) {
    var q = DHA.params(), adId = q.get('ad') || '';
    var state = {
      ad: null, all: [], pack: null, sc: null, assets: {}, sel: [], hist: new (E().History)(120), savedJson: '',
      s: 0.4, fit: true, tool: 'select', space: false, drag: null, guides: [], hover: '', token: 0, raf: 0, draftTimer: 0, dead: false, tab: 'props', lastPick: null
    };

    /* ======================= chooser (no design given) ======================= */
    function showChooser() {
      root.innerHTML =
        '<div class="create-head"><div><div class="eyebrow">Studio</div><h1 id="viewTitle" tabindex="-1">Design Editor</h1>' +
        '<p>Change a design by hand before you export it: move, resize and rotate parts, edit the words, change colours and fonts, add shapes, pictures, a logo or the block map.</p></div></div>' +
        '<div id="edChoose"></div>';
      var box = DHA.$('#edChoose', root);
      if (!state.all.length) {
        box.innerHTML = '<div class="card card-pad ed-empty"><h2 class="card-title">No chosen designs yet</h2><p class="card-sub">The editor works on a design you have chosen for a saved property. Open Generate Advertisement, pick a property, and press <strong>Edit</strong> on one of the three designs.</p>' +
          '<a class="btn btn-gold" href="#/generate">' + DHA.icon('sparkles', 16) + 'Generate Advertisement</a></div>';
        return Promise.resolve();
      }
      box.innerHTML = '<div class="gen-saved-list ed-choose-list">' + state.all.map(function (a) {
        var st = T().style(a.styleId);
        return '<a class="gen-saved-item ed-choose-item" href="#/editor?ad=' + encodeURIComponent(a.id) + '" data-ad="' + esc(a.id) + '"><span class="gen-saved-thumb" aria-hidden="true"></span><div><strong>' + esc(a.title || 'Untitled property') + '</strong>' +
          '<span>' + esc((a.variation ? a.variation + ' · ' : '') + (a.variationName || (st ? st.name : ''))) + ' · ' + esc(T().format(a.formatId).label) + '</span>' +
          (a.edited ? '<span class="badge badge-success">Edited by hand</span>' : '') + '</div></a>';
      }).join('') + '</div>';
      var chain = Promise.resolve();
      state.all.forEach(function (a) {
        chain = chain.then(function () {
          if (state.dead) { return; }
          var holder = DHA.$('[data-ad="' + a.id + '"] .gen-saved-thumb', box); if (!holder) { return; }
          return DHA.ads.sceneFor(a, { maxSide: 400 }).then(function (p) {
            try { holder.appendChild(DHA.scene.toCanvas(p.scene, Object.assign({}, p.assets), 120)); } catch (e) { /* no thumbnail */ }
            p.dispose();
          }).catch(function () { /* a missing thumbnail never blocks the list */ });
        });
      });
      return chain;
    }

    /* ======================= load one design ======================= */
    function describe() {
      var a = state.ad, st = T().style(a.styleId);
      return (a.title || 'Untitled property') + ' · ' + (a.variationName || (st ? st.name : a.styleId)) + ' · ' + T().format(a.formatId).label;
    }

    function load() {
      return DHA.ads.get(adId).then(function (ad) {
        if (!ad) { DHA.toast('Design not found', 'It may have been removed. Choose another one.', 'info'); adId = ''; return showChooser(); }
        state.ad = ad;
        return DHA.ads.sceneFor(ad, { maxSide: 1800 }).then(function (pack) {
          state.pack = pack; state.sc = pack.scene; state.assets = pack.assets;
          E().ensureIds(state.sc.elements);
          state.sc.elements.forEach(E().relayout);
          state.hist.reset(state.sc.elements); state.savedJson = state.hist.stack[0];
          var draft = DHA.settings.get(DRAFT + ad.id, null), good = draft && E().validEdits(draft.edits) && draft.t > (ad.updatedAt || 0);
          if (!good) { if (draft) { DHA.settings.remove(DRAFT + ad.id); } return null; }
          return DHA.confirm({ title: 'Restore your unsaved edits?', message: 'This design has edits from ' + fmtTime(draft.t) + ' that were never saved. Restore them, or discard them and open the saved design.', confirmText: 'Restore edits', cancelText: 'Discard them' }).then(function (yes) {
            if (!yes) { DHA.settings.remove(DRAFT + ad.id); return null; }
            return DHA.ads.sceneFor(Object.assign({}, ad, { edits: draft.edits }), { maxSide: 1800 }).then(function (p2) {
              state.pack.dispose(); state.pack = p2; state.sc = p2.scene; state.assets = p2.assets;
              E().ensureIds(state.sc.elements); state.sc.elements.forEach(E().relayout);
              state.hist.record(state.sc.elements, 'restore'); return 'restored';
            });
          });
        }).then(function (restored) { buildUi(); if (restored) { setStatus('Unsaved edits restored'); } });
      }).catch(function (err) {
        root.innerHTML = '<div class="card card-pad"><h1 id="viewTitle" tabindex="-1" class="card-title">Design Editor</h1><p>This design could not be opened: ' + esc((err && err.userMessage) || (err && err.message) || 'unknown problem') + '</p><p><a class="btn btn-outline" href="#/editor">Choose another design</a></p></div>';
      });
    }

    /* ======================= UI ======================= */
    var el = {};
    function btn(id, icon, label, cls, extra) {
      return '<button type="button" class="btn ' + (cls || 'btn-outline') + ' btn-sm ed-btn" id="' + id + '"' + (extra || '') + ' title="' + esc(label) + '">' + DHA.icon(icon, 16) + '<span class="ed-bl">' + esc(label) + '</span></button>';
    }
    function ibtn(id, icon, label, extra) {
      return '<button type="button" class="icon-btn ed-ibtn" id="' + id + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || '') + '>' + DHA.icon(icon, 18) + '</button>';
    }

    function buildUi() {
      root.innerHTML =
        '<div class="ed" id="ed">' +
          '<div class="ed-head"><div><div class="eyebrow">Design Editor</div><h1 id="viewTitle" tabindex="-1">' + esc(describe()) + '</h1></div>' +
          '<div class="ed-head-end"><span class="ed-status" id="edStatus" role="status" aria-live="polite"></span></div></div>' +
          '<div class="ed-bar" role="toolbar" aria-label="Editor tools">' +
            '<div class="ed-grp"><label class="ed-sel"><span class="sr-only">Design</span><select class="input" id="edDesign" aria-label="Choose another design"></select></label></div>' +
            '<div class="ed-grp">' + ibtn('edUndo', 'undo-2', 'Undo (Ctrl+Z)') + ibtn('edRedo', 'redo-2', 'Redo (Ctrl+Y)') + '</div>' +
            '<div class="ed-grp">' + ibtn('edZoomOut', 'zoom-out', 'Zoom out') + '<button type="button" class="btn btn-ghost btn-sm ed-zoom" id="edZoomLbl" title="Fit the page in the window" aria-label="Zoom level. Press to fit the page">100%</button>' + ibtn('edZoomIn', 'zoom-in', 'Zoom in') +
              ibtn('edFit', 'maximize', 'Fit the page') + ibtn('edHand', 'hand', 'Move the page (hold Space)', ' aria-pressed="false"') + '</div>' +
            '<div class="ed-grp" role="group" aria-label="Add a layer">' + btn('edAddText', 'type', 'Text') + btn('edAddRect', 'square', 'Rectangle') + btn('edAddCircle', 'circle', 'Circle') + btn('edAddLine', 'minus', 'Line') +
              btn('edAddImage', 'image', 'Picture') + btn('edAddLogo', 'star', 'Logo') + btn('edAddMap', 'map', 'Block map') + '</div>' +
            '<div class="ed-grp ed-end">' + btn('edRevert', 'rotate-ccw', 'Original design') + btn('edCopy', 'copy', 'Save as copy') + btn('edSave', 'save', 'Save', 'btn-gold') + btn('edExport', 'download', 'Export') + '</div>' +
          '</div>' +
          '<div class="ed-tabs" role="tablist" aria-label="Panels"><button type="button" role="tab" class="map-chip" data-tab="layers" aria-selected="false">Layers</button><button type="button" role="tab" class="map-chip is-on" data-tab="props" aria-selected="true">Properties</button></div>' +
          '<div class="ed-main ed-tab-props" id="edMain">' +
            '<aside class="ed-side ed-layers" aria-label="Layers"><h2 class="ed-h">Layers <span class="ed-hint">top of the list is in front</span></h2><ul class="ed-list" id="edLayers"></ul></aside>' +
            '<div class="ed-stage" id="edStage" tabindex="-1"><div class="ed-paper" id="edPaper"><canvas id="edCv" role="img" aria-label="The advertisement being edited"></canvas><canvas id="edOv" aria-hidden="true" class="ed-ov" aria-hidden="true"></canvas></div></div>' +
            '<aside class="ed-side ed-props" id="edProps" aria-label="Properties"></aside>' +
          '</div>' +
          '<p class="ed-foot">Click a part to select it, drag to move, use the handles to resize or rotate. Shift-click selects several. Arrow keys nudge (Shift = 10×). Backgrounds and full-page pictures are chosen from the Layers list so they do not get in the way. Text is edited in the Properties panel.</p>' +
        '</div>';
      DHA.hydrateIcons(root);
      ['ed', 'edStage', 'edPaper', 'edCv', 'edOv', 'edLayers', 'edProps', 'edStatus', 'edUndo', 'edRedo', 'edZoomLbl', 'edHand', 'edSave', 'edCopy', 'edRevert', 'edExport', 'edDesign', 'edMain'].forEach(function (id) { el[id] = DHA.$('#' + id, root); });
      el.design = el.edDesign;
      el.edDesign.innerHTML = state.all.map(function (a) {
        var st = T().style(a.styleId);
        return '<option value="' + esc(a.id) + '"' + (a.id === state.ad.id ? ' selected' : '') + '>' + esc((a.title || 'Untitled') + ' · ' + (a.variationName || (st ? st.name : '')) + ' · ' + T().format(a.formatId).label + (a.edited ? ' · edited' : '')) + '</option>';
      }).join('');
      wire();
      fitZoom(); renderLayers(); renderProps(); updateButtons(); setStatus(dirty() ? 'Unsaved changes' : (state.ad.edited ? 'Saved' : 'Original design'));
      el.edStage.focus({ preventScroll: true });
    }

    function byId(id) { var i = E().indexOf(state.sc.elements, id); return i < 0 ? null : state.sc.elements[i]; }
    function selected() { return state.sel.map(byId).filter(Boolean); }
    function one() { return state.sel.length === 1 ? byId(state.sel[0]) : null; }
    function dirty() { return state.hist.stack[state.hist.idx] !== state.savedJson; }

    function setStatus(t) { if (el.edStatus) { el.edStatus.textContent = t; el.edStatus.classList.toggle('is-dirty', dirty()); } }
    function updateButtons() {
      el.edUndo.disabled = !state.hist.canUndo(); el.edRedo.disabled = !state.hist.canRedo();
      el.edSave.disabled = !dirty();
      el.edRevert.disabled = !state.ad.edited && !dirty();
      el.edZoomLbl.textContent = state.fit ? 'Fit · ' + Math.round(state.s * 100) + '%' : Math.round(state.s * 100) + '%';
      el.edHand.setAttribute('aria-pressed', state.tool === 'hand' ? 'true' : 'false'); el.edHand.classList.toggle('is-on', state.tool === 'hand');
      el.edOv.style.cursor = state.tool === 'hand' || state.space ? 'grab' : 'default';
    }

    /* ======================= drawing ======================= */
    function schedule() { if (!state.raf) { state.raf = requestAnimationFrame(function () { state.raf = 0; if (!state.dead) { paint(); } }); } }
    function sizeCanvases() {
      var sc = state.sc, cw = Math.max(1, Math.round(sc.w * state.s)), ch = Math.max(1, Math.round(sc.h * state.s));
      var dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(dpr, MAX_BITMAP / Math.max(cw, ch)); if (k < 0.5) { k = 0.5; }
      el.edPaper.style.width = cw + 'px'; el.edPaper.style.height = ch + 'px';
      [el.edCv, el.edOv].forEach(function (c) {
        c.style.width = cw + 'px'; c.style.height = ch + 'px';
        var bw = Math.round(cw * k), bh = Math.round(ch * k);
        if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
      });
    }
    function paint() {
      if (!state.sc) { return; }
      sizeCanvases();
      try { DHA.scene.render(state.sc, state.assets, el.edCv); } catch (e) { if (window.console) { console.error('[DHA] editor draw failed', e); } }
      paintOverlay();
    }
    function paintOverlay() {
      var c = el.edOv, ctx = c.getContext('2d'), k = c.width / state.sc.w, u = 1 / state.s;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); ctx.setTransform(k, 0, 0, k, 0, 0);
      var gold = '#c9a227', blue = '#2f6fed';
      function poly(pts, color, w, dash) {
        ctx.beginPath(); pts.forEach(function (p, i) { if (i) { ctx.lineTo(p.x, p.y); } else { ctx.moveTo(p.x, p.y); } }); ctx.closePath();
        ctx.lineWidth = w * u; ctx.strokeStyle = color; ctx.setLineDash(dash ? dash.map(function (d) { return d * u; }) : []); ctx.stroke(); ctx.setLineDash([]);
      }
      var hov = state.hover && state.sel.indexOf(state.hover) < 0 ? byId(state.hover) : null;
      if (hov && hov.type !== 'line') { poly(E().corners(hov), gold, 1.5); }
      if (hov && hov.type === 'line') { ctx.beginPath(); ctx.moveTo(hov.x1, hov.y1); ctx.lineTo(hov.x2, hov.y2); ctx.lineWidth = (hov.width || 2) * 1 + 3 * u; ctx.strokeStyle = 'rgba(201,162,39,0.5)'; ctx.stroke(); }
      var els = selected();
      els.forEach(function (e) {
        if (e.type === 'line') { ctx.beginPath(); ctx.moveTo(e.x1, e.y1); ctx.lineTo(e.x2, e.y2); ctx.lineWidth = Math.max(num(e.width, 2), 2 * u) + 2 * u; ctx.strokeStyle = 'rgba(47,111,237,0.35)'; ctx.lineCap = 'round'; ctx.stroke(); }
        else { poly(E().corners(e), blue, 1.75, e.locked ? [6, 4] : null); }
      });
      if (els.length === 1 && !els[0].locked) { drawHandles(ctx, els[0], u, blue); }
      else if (els.length > 1) { var bx = E().unionBox(els.map(E().aabb)); poly([{ x: bx.x, y: bx.y }, { x: bx.x + bx.w, y: bx.y }, { x: bx.x + bx.w, y: bx.y + bx.h }, { x: bx.x, y: bx.y + bx.h }], blue, 1, [5, 4]); }
      ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#ff2d95';
      state.guides.forEach(function (g) {
        ctx.beginPath();
        if (g.axis === 'x') { ctx.moveTo(g.pos, 0); ctx.lineTo(g.pos, state.sc.h); } else { ctx.moveTo(0, g.pos); ctx.lineTo(state.sc.w, g.pos); }
        ctx.stroke();
      });
    }
    function handleList(e) {
      if (e.type === 'line') { return [{ id: 'l1', x: e.x1, y: e.y1 }, { id: 'l2', x: e.x2, y: e.y2 }]; }
      var list = E().HANDLES.filter(function (h) { return e.type !== 'text' || h.length === 2 || h === 'e' || h === 'w'; }).map(function (h) { var p = E().handlePoint(e, h); return { id: h, x: p.x, y: p.y }; });
      if (e.type !== 'line') {
        var top = E().handlePoint(e, 'n'), c = E().center(e), dx = top.x - c.x, dy = top.y - c.y, len = Math.sqrt(dx * dx + dy * dy) || 1, off = 30 / state.s;
        list.push({ id: 'rot', x: top.x + dx / len * off, y: top.y + dy / len * off, from: top });
      }
      return list;
    }
    function drawHandles(ctx, e, u, color) {
      handleList(e).forEach(function (h) {
        if (h.id === 'rot') { ctx.beginPath(); ctx.moveTo(h.from.x, h.from.y); ctx.lineTo(h.x, h.y); ctx.lineWidth = 1.25 * u; ctx.strokeStyle = color; ctx.stroke(); ctx.beginPath(); ctx.arc(h.x, h.y, 6 * u, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.75 * u; ctx.stroke(); return; }
        var s = 5 * u; ctx.beginPath();
        if (h.id === 'l1' || h.id === 'l2') { ctx.arc(h.x, h.y, 6 * u, 0, Math.PI * 2); } else { ctx.rect(h.x - s, h.y - s, s * 2, s * 2); }
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.75 * u; ctx.strokeStyle = color; ctx.stroke();
      });
    }
    function handleAt(pt) {
      var els = selected(); if (els.length !== 1 || els[0].locked) { return null; }
      var list = handleList(els[0]), r = 11 / state.s, best = null, bd = 1e9;
      list.forEach(function (h) { var d = Math.sqrt((h.x - pt.x) * (h.x - pt.x) + (h.y - pt.y) * (h.y - pt.y)); if (d <= r && d < bd) { bd = d; best = h.id; } });
      return best;
    }

    /* ======================= zoom and pan ======================= */
    function setZoom(s, keepFit) {
      var old = state.s; s = Math.max(ZMIN, Math.min(ZMAX, s)); if (Math.abs(s - old) < 1e-4 && !keepFit) { return; }
      var st = el.edStage, cx = st.scrollLeft + st.clientWidth / 2, cy = st.scrollTop + st.clientHeight / 2, rx = cx / Math.max(1, el.edPaper.offsetWidth), ry = cy / Math.max(1, el.edPaper.offsetHeight);
      state.s = s; if (!keepFit) { state.fit = false; }
      paint(); st.scrollLeft = rx * el.edPaper.offsetWidth - st.clientWidth / 2; st.scrollTop = ry * el.edPaper.offsetHeight - st.clientHeight / 2; updateButtons();
    }
    function fitZoom() {
      var st = el.edStage, pad = 40, w = Math.max(100, st.clientWidth - pad), h = Math.max(100, st.clientHeight - pad);
      state.fit = true; state.s = Math.max(ZMIN, Math.min(ZMAX, Math.min(w / state.sc.w, h / state.sc.h)));
      paint(); st.scrollLeft = 0; st.scrollTop = 0; updateButtons();
    }
    function toScene(ev) {
      var r = el.edCv.getBoundingClientRect();
      return { x: (ev.clientX - r.left) / r.width * state.sc.w, y: (ev.clientY - r.top) / r.height * state.sc.h };
    }

    /* ======================= changes and history ======================= */
    function commit(key) {
      if (state.hist.record(state.sc.elements, key)) { onChanged(); } else { updateButtons(); }
    }
    function onChanged() {
      updateButtons(); setStatus(dirty() ? 'Unsaved changes' : (state.ad.edited ? 'Saved' : 'Original design'));
      clearTimeout(state.draftTimer);
      state.draftTimer = setTimeout(flushDraft, 700);
    }
    /* Export what is on the page now, saved or not. */
    function exportNow() {
      if (!state.sc || !DHA.exporter) { return; }
      var d = dirty();
      DHA.exporter.open({ ad: state.ad, edits: d ? E().serialise(state.sc) : null, unsaved: d });
    }
    function flushDraft() {
      clearTimeout(state.draftTimer); state.draftTimer = 0;
      if (!state.ad || !state.sc || state.skipDraft) { return; }
      if (!dirty()) { DHA.settings.remove(DRAFT + state.ad.id); return; }
      try { DHA.settings.set(DRAFT + state.ad.id, { t: Date.now(), edits: E().serialise(state.sc) }); } catch (e) { /* a draft is a convenience only */ }
    }
    function applyList(list) {
      state.sc.elements = list; E().ensureIds(list); list.forEach(E().relayout);
      state.sel = state.sel.filter(function (id) { return !!byId(id); });
      renderLayers(); renderProps(); schedule(); onChanged();
    }
    function undo() { var s = state.hist.undo(); if (s) { applyList(s); } }
    function redo() { var s = state.hist.redo(); if (s) { applyList(s); } }

    function select(ids, keepProps) {
      state.sel = ids.slice(); renderLayers(); if (!keepProps) { renderProps(); } schedule();
    }
    function structure(key) { renderLayers(); renderProps(); schedule(); commit(key); }

    function defaultTextColor() {
      var bg = E().backgroundLayer(state.sc), f = bg && bg.fill, c = typeof f === 'string' ? f : (f && f.stops && f.stops[0] && f.stops[0][1]);
      if (!c) { return '#111111'; }
      var p = toColor(c), n = parseInt(p.hex.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      return lum < 0.5 ? '#ffffff' : '#111111';
    }

    function addEl(e, key) {
      state.sc.elements.push(e); E().relayout(e); state.sel = [e.id]; structure(key || 'add');
      DHA.toast('Added', E().layerName(e, state.sc) + ' is on the page. Drag it into place.', 'success');
    }
    function addText() { var t = E().newText(state.sc, 'New text'); t.color = defaultTextColor(); addEl(t); setTimeout(function () { var ta = DHA.$('#pText', el.edProps); if (ta) { ta.focus(); ta.select(); } }, 30); }
    function addShape(kind) { addEl(E().newShape(state.sc, kind)); }
    function addPicture(opts) {
      opts = opts || {};
      DHA.images.pick({ max: 1, selected: [], title: opts.logo ? 'Choose a logo' : 'Choose a picture', doneLabel: opts.logo ? 'Use this logo' : 'Use this picture', hint: opts.logo ? 'Choose or upload your logo. A PNG with a clear background works best.' : 'Choose one picture from your library, or upload a new one.' }).then(function (ids) {
        if (!ids || !ids.length) { return; }
        return DHA.ads.loadPicture(ids[0], 1800).then(function (cv) {
          if (!cv) { DHA.toast('Could not use that picture', 'It could not be opened. Try another one.', 'error'); return; }
          var key = 'lib:' + ids[0]; state.assets[key] = cv;
          var e = E().newImage(state.sc, key, cv.width, cv.height, opts); addEl(e);
        });
      });
    }
    function addMap() {
      var raw = DHA.property.sanitizeRaw(state.ad.data || {});
      if (!raw.phase || !raw.block) { DHA.toast('No block on this property', 'Choose a phase and block in Edit details first, then the saved map can be added.', 'info'); return; }
      T().loadAssets(Object.assign({}, raw, { photos: '' }), { maxSide: 1800 }).then(function (l) {
        if (!l.assets.map) { DHA.toast('No saved map for this block', 'Crop Phase ' + raw.phase + ' Block ' + raw.block + ' in the DHA Maps Library first. Nothing is drawn from guesses.', 'info'); return; }
        state.assets.map = l.assets.map;
        var e = E().newImage(state.sc, 'map', l.assets.map.width, l.assets.map.height, { map: true });
        if (l.info.marker) { e.marker = { x: l.info.marker.x, y: l.info.marker.y, color: '#d32f2f' }; }
        addEl(e);
      });
    }
    function deleteSel() {
      var ids = state.sel.filter(function (id) { var e = byId(id); return e && !e.locked; });
      if (!ids.length) { if (state.sel.length) { DHA.toast('Layer is locked', 'Unlock it in the Layers list to delete it.', 'info'); } return; }
      E().remove(state.sc, ids); state.sel = []; structure('delete');
    }
    function duplicateSel() {
      if (!state.sel.length) { return; }
      var made = E().duplicate(state.sc, state.sel, 24); state.sel = made.map(function (m) { return m.id; }); structure('dup');
    }
    function nudge(dx, dy) {
      var els = selected().filter(function (e) { return !e.locked; }); if (!els.length) { return; }
      els.forEach(function (e) { E().move(e, dx, dy); E().relayout(e); }); schedule(); renderPropsValues(); commit('nudge');
    }
    function order(how) { if (E().reorder(state.sc, state.sel, how)) { structure('order'); } }
    function align(how) { if (E().align(state.sc, state.sel.filter(function (id) { var e = byId(id); return e && !e.locked; }), how)) { schedule(); renderPropsValues(); commit('align'); } }

    /* ======================= layers list ======================= */
    function renderLayers() {
      var els = state.sc.elements, html = '';
      for (var i = els.length - 1; i >= 0; i--) {
        var e = els[i], on = state.sel.indexOf(e.id) > -1, name = E().layerName(e, state.sc);
        var missing = e.type === 'image' && !e.art && !state.assets[e.src] && !(state.sc.assets && state.sc.assets[e.src]);
        html += '<li class="ed-row' + (on ? ' is-sel' : '') + (e.hidden ? ' is-off' : '') + '" draggable="true" data-id="' + esc(e.id) + '">' +
          '<button type="button" class="ed-row-main" data-pick="' + esc(e.id) + '" aria-pressed="' + on + '" title="' + esc(name) + '">' + DHA.icon(E().layerKind(e), 16) +
          '<span class="ed-row-name">' + esc(name) + '</span>' + (missing ? '<span class="badge">missing picture</span>' : '') + '</button>' +
          '<button type="button" class="ed-row-btn" data-hide="' + esc(e.id) + '" aria-label="' + (e.hidden ? 'Show' : 'Hide') + ' ' + esc(name) + '" aria-pressed="' + !!e.hidden + '">' + DHA.icon(e.hidden ? 'eye-off' : 'eye', 15) + '</button>' +
          '<button type="button" class="ed-row-btn" data-lock="' + esc(e.id) + '" aria-label="' + (e.locked ? 'Unlock' : 'Lock') + ' ' + esc(name) + '" aria-pressed="' + !!e.locked + '">' + DHA.icon(e.locked ? 'lock' : 'lock-open', 15) + '</button></li>';
      }
      el.edLayers.innerHTML = html;
    }

    /* ======================= properties panel ======================= */
    function nf(label, p, v, o) {
      o = o || {};
      return '<label class="ed-f' + (o.cls ? ' ' + o.cls : '') + '"><span>' + esc(label) + '</span><input class="input" type="number" data-p="' + p + '" value="' + (v == null ? '' : r1(v)) + '" step="' + (o.step || 1) + '"' + (o.min != null ? ' min="' + o.min + '"' : '') + (o.max != null ? ' max="' + o.max + '"' : '') + (o.dis ? ' disabled' : '') + '></label>';
    }
    function rf(label, p, v, min, max, step, unit) {
      return '<label class="ed-f ed-f-wide"><span>' + esc(label) + ' <output data-out="' + p + '">' + r1(v) + (unit || '') + '</output></span><input type="range" data-p="' + p + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + v + '"></label>';
    }
    function cf(label, p, color, withAlpha) {
      var c = toColor(color);
      return '<div class="ed-f ed-color"><span>' + esc(label) + '</span><input type="color" data-p="' + p + '" value="' + c.hex + '" aria-label="' + esc(label) + '">' +
        (withAlpha ? '<input type="range" data-p="' + p + '-a" min="0" max="100" value="' + Math.round(c.a * 100) + '" aria-label="' + esc(label) + ' opacity" title="Opacity of this colour">' : '') + '</div>';
    }
    function sec(title, body) { return '<section class="ed-sec"><h3>' + esc(title) + '</h3>' + body + '</section>'; }
    function ib(act, icon, label, extra) { return '<button type="button" class="icon-btn ed-ibtn" data-act="' + act + '" aria-label="' + esc(label) + '" title="' + esc(label) + '"' + (extra || '') + '>' + DHA.icon(icon, 17) + '</button>'; }

    function alignRow() {
      return '<div class="ed-ibar" role="group" aria-label="Align">' + ib('align-left', 'align-start-vertical', 'Align left') + ib('align-center', 'align-center-vertical', 'Centre horizontally') + ib('align-right', 'align-end-vertical', 'Align right') +
        ib('align-top', 'align-start-horizontal', 'Align top') + ib('align-middle', 'align-center-horizontal', 'Centre vertically') + ib('align-bottom', 'align-end-horizontal', 'Align bottom') + '</div>';
    }
    function orderRow() {
      return '<div class="ed-ibar" role="group" aria-label="Layer order">' + ib('front', 'chevrons-up', 'Bring to front') + ib('forward', 'arrow-up', 'Bring forward') + ib('backward', 'arrow-down', 'Send backward') + ib('back', 'chevrons-down', 'Send to back') + '</div>';
    }
    function actionRow(e) {
      return '<div class="ed-ibar" role="group" aria-label="Layer actions">' + ib('dup', 'copy', 'Duplicate (Ctrl+D)') + ib('del', 'trash-2', 'Delete (Delete key)') +
        ib('hide', e && e.hidden ? 'eye-off' : 'eye', e && e.hidden ? 'Show' : 'Hide') + ib('lock', e && e.locked ? 'lock' : 'lock-open', e && e.locked ? 'Unlock' : 'Lock') + '</div>';
    }

    function fillEditor(e, key, label) {
      var f = e[key];
      if (f && typeof f === 'object') {
        var rows = (f.stops || []).slice(0, 5).map(function (s, i) { return cf(label + ' colour ' + (i + 1), 'stop-' + key + '-' + i, s[1], true); }).join('');
        return '<div class="ed-fillbox">' + rows + (f.type !== 'radial' ? nf('Angle', 'angle-' + key, f.angle == null ? 180 : f.angle, { min: -360, max: 360 }) : '') +
          '<button type="button" class="btn btn-outline btn-sm" data-act="solid-' + key + '">Make it one colour</button></div>';
      }
      return '<div class="ed-fillbox">' + (f ? cf(label, key, f, true) : '<p class="ed-hint">No ' + esc(label.toLowerCase()) + '.</p><button type="button" class="btn btn-outline btn-sm" data-act="addfill-' + key + '">Add ' + esc(label.toLowerCase()) + '</button>') +
        (f && (e.type === 'rect' || e.type === 'ellipse' || e.type === 'poly') ? '<button type="button" class="btn btn-ghost btn-sm" data-act="nofill-' + key + '">No ' + esc(label.toLowerCase()) + '</button>' : '') + '</div>';
    }
    function strokeEditor(e) {
      var s = e.stroke || { color: '#000000', width: 0 };
      return nf('Border width', 'strokeW', s.width || 0, { min: 0, max: 80 }) + cf('Border colour', 'strokeC', s.color || '#000000', true);
    }

    function boxFields(e) {
      var b = E().bounds(e);
      if (e.type === 'line') { return '<div class="ed-grid2">' + nf('X1', 'x1', e.x1) + nf('Y1', 'y1', e.y1) + nf('X2', 'x2', e.x2) + nf('Y2', 'y2', e.y2) + '</div>'; }
      return '<div class="ed-grid2">' + nf('X', 'x', b.x) + nf('Y', 'y', b.y) + nf('Width', 'w', b.w, { min: E().MIN_SIZE }) + nf('Height', 'h', b.h, { min: E().MIN_SIZE, dis: e.type === 'text' }) + '</div>' +
        (e.type === 'text' ? '<p class="ed-hint">Text height follows its words and size.</p>' : '');
    }

    function renderProps() {
      var els = selected(), html = '';
      if (!els.length) { html = pageProps(); }
      else if (els.length > 1) {
        html = sec(els.length + ' layers selected', '<p class="ed-hint">Move them together by dragging. Align them to each other, or change their order.</p>') + sec('Align', alignRow()) + sec('Order', orderRow()) +
          sec('Opacity', rf('Opacity', 'opacity', Math.round(num(els[0].opacity, 1) * 100), 0, 100, 1, '%')) + sec('Actions', actionRow(null));
      } else {
        var e = els[0];
        html += '<h2 class="ed-h">' + esc(E().layerName(e, state.sc)) + (e.locked ? ' <span class="badge">locked</span>' : '') + '</h2>';
        if (e.locked) { html += '<p class="ed-hint">This layer is locked. Unlock it to change it.</p>' + sec('Actions', actionRow(e)); }
        else {
          html += sec('Position and size', boxFields(e)) + (e.type === 'line' ? '' : sec('Rotation', nf('Degrees', 'rot', num(e.rot, 0), { min: -180, max: 180 }) + '<button type="button" class="btn btn-ghost btn-sm" data-act="rot0">Straighten</button>'));
          if (e.type === 'text') { html += textProps(e); }
          else if (e.type === 'image') { html += imageProps(e); }
          else if (e.type === 'line') { html += sec('Line', cf('Colour', 'color', e.color || '#000000', true) + nf('Thickness', 'width', num(e.width, 1), { min: 1, max: 80 }) + '<label class="ed-chk"><input type="checkbox" data-p="dash"' + (e.dash ? ' checked' : '') + '> Dashed</label><label class="ed-chk"><input type="checkbox" data-p="cap"' + (e.cap === 'round' ? ' checked' : '') + '> Rounded ends</label>'); }
          else if (e.type === 'glass') { html += sec('Glass panel', cf('Tint', 'fill', e.fill || 'rgba(255,255,255,0.16)', true) + rf('Frosting', 'blur', num(e.blur, 16), 0, 40, 1, 'px') + nf('Corner radius', 'radius', radiusOf(e), { min: 0, max: 500 }) + strokeEditor(e)); }
          else { html += sec('Fill', fillEditor(e, 'fill', 'Fill')) + (e.type === 'rect' ? sec('Corners', nf('Corner radius', 'radius', radiusOf(e), { min: 0, max: 500 })) : '') + sec('Border', strokeEditor(e)) + sec('Shadow', '<label class="ed-chk"><input type="checkbox" data-p="shadow"' + (e.shadow ? ' checked' : '') + '> Soft shadow</label>'); }
          html += sec('Opacity', rf('Opacity', 'opacity', Math.round(num(e.opacity, 1) * 100), 0, 100, 1, '%')) + sec('Align to page', alignRow()) + sec('Order', orderRow()) + sec('Actions', actionRow(e));
        }
      }
      el.edProps.innerHTML = html; DHA.hydrateIcons(el.edProps);
    }
    function radiusOf(e) { return Array.isArray(e.radius) ? num(e.radius[0], 0) : num(e.radius, 0); }

    function textProps(e) {
      var f = E().fontOf(e.font.family), fonts = E().FONTS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === f.id ? ' selected' : '') + '>' + esc(x.label) + '</option>'; }).join('');
      var weights = f.weights.map(function (w) { return '<option value="' + w + '"' + (w === num(e.font.weight, 400) ? ' selected' : '') + '>' + ({ 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold' }[w] || w) + '</option>'; }).join('');
      var al = ['left', 'center', 'right'].map(function (a) { return '<button type="button" class="icon-btn ed-ibtn' + (e.align === a ? ' is-on' : '') + '" data-align="' + a + '" aria-pressed="' + (e.align === a) + '" aria-label="Align text ' + a + '">' + DHA.icon('align-' + a, 17) + '</button>'; }).join('');
      var italicOk = f.italic.indexOf(num(e.font.weight, 400)) > -1;
      return sec('Words', '<label class="ed-f ed-f-wide"><span>Text</span><textarea class="input" id="pText" data-p="text" rows="4" aria-label="Text">' + esc(e.text) + '</textarea></label>') +
        sec('Font', '<label class="ed-f ed-f-wide"><span>Typeface</span><select class="input" data-p="family">' + fonts + '</select></label>' +
          '<div class="ed-grid2"><label class="ed-f"><span>Weight</span><select class="input" data-p="weight">' + weights + '</select></label>' + nf('Size', 'size', num(e.font.size, 24), { min: 6, max: 600 }) + '</div>' +
          '<label class="ed-chk"><input type="checkbox" data-p="italic"' + (e.font.style === 'italic' ? ' checked' : '') + (italicOk ? '' : ' disabled') + '> Italic' + (italicOk ? '' : ' <span class="ed-hint">(not in this weight)</span>') + '</label>' +
          '<label class="ed-chk"><input type="checkbox" data-p="upper"' + (e.upper ? ' checked' : '') + '> CAPITALS</label>' +
          cf('Colour', 'color', e.color || '#000000', true) +
          '<div class="ed-ibar" role="group" aria-label="Text alignment">' + al + '</div>' +
          '<div class="ed-grid2">' + nf('Line spacing', 'lh', num(e.lh, 1.2), { min: 0.6, max: 3, step: 0.05 }) + nf('Letter spacing', 'ls', num(e.ls, 0), { min: -0.2, max: 1, step: 0.01 }) + '</div>' +
          '<label class="ed-chk"><input type="checkbox" data-p="shadow"' + (e.shadow ? ' checked' : '') + '> Soft shadow</label>');
    }
    function imageProps(e) {
      var pic = e.src === 'map' ? 'The block map is the region you cropped in the DHA Maps Library, so it cannot be swapped here.' : '';
      return sec('Picture', '<div class="ed-grid2"><label class="ed-f"><span>Fit</span><select class="input" data-p="fit"><option value="cover"' + (e.fit !== 'contain' ? ' selected' : '') + '>Fill the box (crop)</option><option value="contain"' + (e.fit === 'contain' ? ' selected' : '') + '>Show all of it</option></select></label>' + nf('Corner radius', 'radius', radiusOf(e), { min: 0, max: 500 }) + '</div>' +
        (e.fit !== 'contain' ? rf('Crop: left / right', 'focalX', Math.round(num(e.focal && e.focal[0], 0.5) * 100), 0, 100, 1, '%') + rf('Crop: top / bottom', 'focalY', Math.round(num(e.focal && e.focal[1], 0.5) * 100), 0, 100, 1, '%') : '') +
        (e.src === 'map' || e.role === 'map' ? '' : '<button type="button" class="btn btn-outline btn-sm" data-act="replace">' + DHA.icon('image', 16) + 'Replace picture</button>') + (pic ? '<p class="ed-hint">' + esc(pic) + '</p>' : '') +
        (e.bg !== undefined ? cf('Behind the picture', 'bg', e.bg || '#ffffff', false) : '')) + sec('Border', strokeEditor(e)) + sec('Shadow', '<label class="ed-chk"><input type="checkbox" data-p="shadow"' + (e.shadow ? ' checked' : '') + '> Soft shadow</label>');
    }
    function pageProps() {
      var bg = E().backgroundLayer(state.sc), body;
      if (bg) { body = '<p class="ed-hint">Page background (also in the Layers list).</p>' + fillEditor(bg, 'fill', 'Background'); }
      else { body = '<p class="ed-hint">This design has no plain background layer.</p><button type="button" class="btn btn-outline btn-sm" data-act="addbg">Add a background colour</button>'; }
      return '<h2 class="ed-h">Page</h2>' + sec('Size', '<p class="ed-hint">' + state.sc.w + ' × ' + state.sc.h + ' px · ' + esc(T().format(state.ad.formatId).label) + '</p>') + sec('Background', body) +
        sec('Tips', '<p class="ed-hint">Click a part of the design to edit it. Hold Space and drag, or use the hand tool, to move around when zoomed in.</p>');
    }

    /* Keeps the panel's inputs in step with the layer (after a drag or nudge) without rebuilding it. */
    function renderPropsValues() {
      var e = one(); if (!e || e.locked) { return; }
      var b = E().bounds(e), vals = { x: b.x, y: b.y, w: b.w, h: b.h, rot: num(e.rot, 0), x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, size: e.font && e.font.size };
      DHA.$$('[data-p]', el.edProps).forEach(function (inp) {
        var p = inp.getAttribute('data-p'); if (inp === document.activeElement || !(p in vals) || vals[p] == null) { return; }
        inp.value = r1(vals[p]);
      });
    }

    /* ======================= applying a property ======================= */
    function setColorOn(target, key, hex, alpha) { var c = E().makeColor(hex, alpha); if (c) { target[key] = c; } }
    function applyProp(inp) {
      var p = inp.getAttribute('data-p'), e = one(), v = inp.type === 'checkbox' ? inp.checked : inp.value, n = num(v, NaN), multi = false, key = 'p:' + p;
      if (!e && state.sel.length > 1 && p === 'opacity') { selected().forEach(function (x) { x.opacity = Math.max(0, Math.min(1, n / 100)); }); multi = true; }
      else if (!e) {
        var bg = E().backgroundLayer(state.sc); if (!bg) { return; }
        e = bg;
      }
      if (!multi) {
        var m;
        if (p === 'opacity') { e.opacity = Math.max(0, Math.min(1, n / 100)); }
        else if (p === 'x' || p === 'y' || p === 'w' || p === 'h') { if (!isFinite(n)) { return; } setBox(e, p, n); }
        else if (/^[xy][12]$/.test(p)) { if (!isFinite(n)) { return; } e[p] = n; }
        else if (p === 'rot') { if (!isFinite(n)) { return; } n = ((n % 360) + 540) % 360 - 180; if (n === 0) { delete e.rot; } else { e.rot = n; } }
        else if (p === 'text') { e.text = String(v); E().fitText(e); }
        else if (p === 'family') {
          var f = E().FONTS.filter(function (x) { return x.id === v; })[0]; if (!f) { return; }
          e.font.family = f.stack; e.font.weight = E().nearestWeight(f, e.font.weight); if (f.italic.indexOf(e.font.weight) < 0) { e.font.style = 'normal'; } E().fitText(e); renderProps();
        }
        else if (p === 'weight') { e.font.weight = num(v, 400); if (E().fontOf(e.font.family).italic.indexOf(e.font.weight) < 0) { e.font.style = 'normal'; } E().fitText(e); renderProps(); }
        else if (p === 'italic') { e.font.style = inp.checked ? 'italic' : 'normal'; E().fitText(e); }
        else if (p === 'size') { if (!isFinite(n)) { return; } e.font.size = Math.max(6, Math.min(600, n)); E().fitText(e); }
        else if (p === 'upper') { e.upper = inp.checked; E().fitText(e); }
        else if (p === 'lh') { if (!isFinite(n)) { return; } e.lh = Math.max(0.6, Math.min(3, n)); E().fitText(e); }
        else if (p === 'ls') { if (!isFinite(n)) { return; } e.ls = Math.max(-0.2, Math.min(1, n)); E().fitText(e); }
        else if (p === 'shadow') { e.shadow = inp.checked ? (e.type === 'text' ? { color: 'rgba(0,0,0,0.45)', blur: 10, x: 0, y: 3 } : { color: 'rgba(0,0,0,0.3)', blur: 24, x: 0, y: 10 }) : null; }
        else if (p === 'radius') { if (!isFinite(n)) { return; } e.radius = Math.max(0, n); }
        else if (p === 'fit') { e.fit = v; renderProps(); }
        else if (p === 'focalX' || p === 'focalY') { e.focal = e.focal || [0.5, 0.5]; e.focal[p === 'focalX' ? 0 : 1] = Math.max(0, Math.min(1, n / 100)); }
        else if (p === 'blur') { e.blur = n; }
        else if (p === 'width') { if (!isFinite(n)) { return; } e.width = Math.max(1, n); }
        else if (p === 'dash') { if (inp.checked) { e.dash = [Math.max(10, num(e.width, 4) * 3), Math.max(8, num(e.width, 4) * 2)]; } else { delete e.dash; } }
        else if (p === 'cap') { e.cap = inp.checked ? 'round' : 'butt'; }
        else if (p === 'strokeW') { if (!isFinite(n)) { return; } if (n <= 0) { e.stroke = null; } else { e.stroke = Object.assign({ color: '#000000' }, e.stroke || {}, { width: n }); } }
        else if (p === 'strokeC' || p === 'strokeC-a') {
          var sw = e.stroke || { color: '#000000', width: 0 }, base = toColor(sw.color), root0 = DHA.$('[data-p="strokeC"]', el.edProps), al = DHA.$('[data-p="strokeC-a"]', el.edProps);
          setColorOn(sw, 'color', root0 ? root0.value : base.hex, al ? num(al.value, 100) / 100 : base.a); if (!sw.width) { sw.width = 4; } e.stroke = sw; if (!e.stroke.width) { renderProps(); }
        }
        else if ((m = /^angle-(\w+)$/.exec(p))) { if (isFinite(n) && e[m[1]] && typeof e[m[1]] === 'object') { e[m[1]].angle = n; } }
        else if ((m = /^stop-(\w+)-(\d+)(-a)?$/.exec(p))) {
          var g = e[m[1]]; if (!g || !g.stops || !g.stops[+m[2]]) { return; }
          var h = DHA.$('[data-p="stop-' + m[1] + '-' + m[2] + '"]', el.edProps), a2 = DHA.$('[data-p="stop-' + m[1] + '-' + m[2] + '-a"]', el.edProps);
          var cc = E().makeColor(h ? h.value : '#000000', a2 ? num(a2.value, 100) / 100 : 1); if (cc) { g.stops[+m[2]][1] = cc; }
        }
        else if ((m = /^([a-z]+)(-a)?$/.exec(p)) && (p === 'fill' || p === 'color' || p === 'bg' || p === 'fill-a' || p === 'color-a' || p === 'bg-a')) {
          var k2 = m[1], h2 = DHA.$('[data-p="' + k2 + '"]', el.edProps), a3 = DHA.$('[data-p="' + k2 + '-a"]', el.edProps), cur = toColor(typeof e[k2] === 'string' ? e[k2] : '#000000');
          var nc = E().makeColor(h2 ? h2.value : cur.hex, a3 ? num(a3.value, 100) / 100 : cur.a); if (nc) { e[k2] = nc; }
        }
        else { return; }
        E().relayout(e);
      }
      // keep dependent displays in step
      var out = DHA.$('[data-out="' + p + '"]', el.edProps); if (out) { out.textContent = (p === 'opacity' || p.indexOf('focal') === 0 ? Math.round(num(v, 0)) + '%' : r1(num(v, 0)) + (p === 'blur' ? 'px' : '')); }
      if (p === 'text') { renderLayersNameOnly(e); renderPropsValues(); } else if (p === 'x' || p === 'y' || p === 'w' || p === 'h' || p === 'size' || p === 'lh' || p === 'ls' || p === 'upper' || p === 'family') { renderPropsValues(); }
      schedule(); commit(key);
    }
    function renderLayersNameOnly(e) {
      var row = DHA.$('[data-pick="' + e.id + '"] .ed-row-name', el.edLayers); if (row) { row.textContent = E().layerName(e, state.sc); }
    }
    function setBox(e, p, n) {
      var b = E().bounds(e);
      if (e.type === 'text') {
        if (p === 'x') { e.x += n - b.x; } else if (p === 'y') { e.y += n - b.y; } else if (p === 'w') { e.w = Math.max(E().MIN_SIZE, n); E().fitText(e); }
        return;
      }
      if (e.type === 'poly') {
        var nb = { x: b.x, y: b.y, w: b.w, h: b.h }; nb[p] = (p === 'w' || p === 'h') ? Math.max(E().MIN_SIZE, n) : n;
        var sx = b.w ? nb.w / b.w : 1, sy = b.h ? nb.h / b.h : 1;
        e.points = e.points.map(function (pt) { return [nb.x + (pt[0] - b.x) * sx, nb.y + (pt[1] - b.y) * sy]; }); return;
      }
      if (p === 'w' || p === 'h') { e[p] = Math.max(E().MIN_SIZE, n); } else { e[p] = n; }
    }

    function panelAction(act) {
      var e = one(), m;
      if (act === 'dup') { duplicateSel(); }
      else if (act === 'del') { deleteSel(); }
      else if (act === 'hide') { selected().forEach(function (x) { x.hidden = !x.hidden; }); structure('hide'); }
      else if (act === 'lock') { selected().forEach(function (x) { x.locked = !x.locked; }); structure('lock'); }
      else if (act === 'front' || act === 'forward' || act === 'backward' || act === 'back') { order(act); }
      else if (/^align-/.test(act)) { align({ 'align-left': 'left', 'align-center': 'center', 'align-right': 'right', 'align-top': 'top', 'align-middle': 'middle', 'align-bottom': 'bottom' }[act]); }
      else if (act === 'rot0' && e) { delete e.rot; schedule(); renderProps(); commit('rot'); }
      else if (act === 'replace' && e) {
        DHA.images.pick({ max: 1, selected: [], title: 'Replace the picture', doneLabel: 'Use this picture' }).then(function (ids) {
          if (!ids || !ids.length) { return; }
          return DHA.ads.loadPicture(ids[0], 1800).then(function (cv) {
            if (!cv) { DHA.toast('Could not use that picture', 'It could not be opened. Try another one.', 'error'); return; }
            var key = 'lib:' + ids[0]; state.assets[key] = cv; e.src = key; delete e.art; delete e.artSpec; e.focal = [0.5, 0.5]; structure('replace');
          });
        });
      }
      else if (act === 'addbg') { var bg = E().addBackground(state.sc, '#ffffff'); state.sel = []; structure('bg'); void bg; }
      else if ((m = /^solid-(\w+)$/.exec(act))) {
        var tgt = e || E().backgroundLayer(state.sc); if (!tgt) { return; }
        var g = tgt[m[1]]; if (g && g.stops && g.stops.length) { tgt[m[1]] = g.stops[0][1]; structure('solid'); }
      }
      else if ((m = /^nofill-(\w+)$/.exec(act))) { var t2 = e || E().backgroundLayer(state.sc); if (t2) { t2[m[1]] = null; structure('nofill'); } }
      else if ((m = /^addfill-(\w+)$/.exec(act))) { var t3 = e || E().backgroundLayer(state.sc); if (t3) { t3[m[1]] = '#d4af37'; structure('addfill'); } }
    }

    /* ======================= events ======================= */
    function wire() {
      /* toolbar */
      el.edUndo.addEventListener('click', undo); el.edRedo.addEventListener('click', redo);
      DHA.$('#edZoomIn', root).addEventListener('click', function () { setZoom(state.s * 1.25); });
      DHA.$('#edZoomOut', root).addEventListener('click', function () { setZoom(state.s / 1.25); });
      DHA.$('#edFit', root).addEventListener('click', fitZoom); el.edZoomLbl.addEventListener('click', fitZoom);
      el.edHand.addEventListener('click', function () { state.tool = state.tool === 'hand' ? 'select' : 'hand'; updateButtons(); });
      DHA.$('#edAddText', root).addEventListener('click', addText);
      DHA.$('#edAddRect', root).addEventListener('click', function () { addShape('rect'); });
      DHA.$('#edAddCircle', root).addEventListener('click', function () { addShape('ellipse'); });
      DHA.$('#edAddLine', root).addEventListener('click', function () { addShape('line'); });
      DHA.$('#edAddImage', root).addEventListener('click', function () { addPicture({}); });
      DHA.$('#edAddLogo', root).addEventListener('click', function () { addPicture({ logo: true }); });
      DHA.$('#edAddMap', root).addEventListener('click', addMap);
      el.edExport.addEventListener('click', exportNow); el.edSave.addEventListener('click', save); el.edCopy.addEventListener('click', saveCopy); el.edRevert.addEventListener('click', revert);
      el.edDesign.addEventListener('change', function () { flushDraft(); DHA.navigate('editor', { ad: el.edDesign.value }); });
      DHA.$$('[data-tab]', root).forEach(function (b) {
        b.addEventListener('click', function () {
          state.tab = b.getAttribute('data-tab'); el.edMain.className = 'ed-main ed-tab-' + state.tab;
          DHA.$$('[data-tab]', root).forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); });
        });
      });

      /* layers */
      el.edLayers.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-pick],[data-hide],[data-lock]'); if (!b) { return; }
        if (b.hasAttribute('data-pick')) {
          var id = b.getAttribute('data-pick');
          if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { var i = state.sel.indexOf(id); if (i > -1) { state.sel.splice(i, 1); } else { state.sel.push(id); } select(state.sel); } else { select([id]); }
        } else if (b.hasAttribute('data-hide')) { var h = byId(b.getAttribute('data-hide')); if (h) { h.hidden = !h.hidden; structure('hide'); } }
        else { var l = byId(b.getAttribute('data-lock')); if (l) { l.locked = !l.locked; structure('lock'); } }
      });
      var dragId = '';
      el.edLayers.addEventListener('dragstart', function (ev) { var row = ev.target.closest('.ed-row'); if (!row) { return; } dragId = row.getAttribute('data-id'); try { ev.dataTransfer.setData('text/plain', dragId); ev.dataTransfer.effectAllowed = 'move'; } catch (e) { /* ok */ } row.classList.add('is-drag'); });
      el.edLayers.addEventListener('dragend', function () { dragId = ''; DHA.$$('.ed-row', el.edLayers).forEach(function (r) { r.classList.remove('is-drag', 'is-over'); }); });
      el.edLayers.addEventListener('dragover', function (ev) { if (!dragId) { return; } var row = ev.target.closest('.ed-row'); if (!row) { return; } ev.preventDefault(); DHA.$$('.ed-row', el.edLayers).forEach(function (r) { r.classList.toggle('is-over', r === row); }); });
      el.edLayers.addEventListener('drop', function (ev) {
        if (!dragId) { return; } var row = ev.target.closest('.ed-row'); if (!row) { return; } ev.preventDefault();
        var to = E().indexOf(state.sc.elements, row.getAttribute('data-id')); if (E().moveTo(state.sc, dragId, to)) { structure('reorder'); } dragId = '';
      });

      /* properties */
      el.edProps.addEventListener('input', function (ev) { var t = ev.target; if (t.hasAttribute && t.hasAttribute('data-p') && t.type !== 'checkbox' && t.tagName !== 'SELECT') { applyProp(t); } });
      el.edProps.addEventListener('change', function (ev) { var t = ev.target; if (t.hasAttribute && t.hasAttribute('data-p') && (t.type === 'checkbox' || t.tagName === 'SELECT')) { applyProp(t); } });
      el.edProps.addEventListener('click', function (ev) {
        var a = ev.target.closest('[data-act]'); if (a) { panelAction(a.getAttribute('data-act')); return; }
        var al = ev.target.closest('[data-align]');
        if (al) { var e = one(); if (e) { e.align = al.getAttribute('data-align'); E().relayout(e); renderProps(); schedule(); commit('align-text'); } }
      });

      /* canvas */
      el.edOv.addEventListener('pointerdown', onDown); el.edOv.addEventListener('pointermove', onMove); el.edOv.addEventListener('pointerup', onUp); el.edOv.addEventListener('pointercancel', onUp);
      el.edOv.addEventListener('dblclick', function (ev) {
        var pt = toScene(ev), hit = E().pick(state.sc, pt.x, pt.y, 6 / state.s);
        if (hit && hit.type === 'text') { select([hit.id]); state.tab = 'props'; var ta = DHA.$('#pText', el.edProps); if (ta) { ta.focus(); ta.select(); } }
      });
      el.edStage.addEventListener('pointerdown', function (ev) { if (ev.target === el.edStage && state.sel.length && state.tool !== 'hand') { select([]); } });   // the grey area around the page clears the selection
      el.edStage.addEventListener('wheel', function (ev) {
        if (!ev.ctrlKey && !ev.metaKey) { return; }
        ev.preventDefault(); setZoom(state.s * Math.pow(1.0015, -ev.deltaY));
      }, { passive: false });
      window.addEventListener('resize', onResize);
      document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp);
      window.addEventListener('beforeunload', onBeforeUnload);
      window.addEventListener('hashchange', leave, { once: true });
    }
    function onResize() { if (state.dead || !el.edStage) { return; } if (state.fit) { fitZoom(); } }
    function onBeforeUnload(ev) { if (dirty()) { flushDraft(); ev.preventDefault(); ev.returnValue = ''; } }
    function leave() {
      state.dead = true; flushDraft();
      window.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('beforeunload', onBeforeUnload);
      if (state.raf) { cancelAnimationFrame(state.raf); }
      try { if (state.pack) { state.pack.dispose(); } T().disposeAssets(state.assets); } catch (e) { /* freeing memory is best effort */ }
    }

    function onDown(ev) {
      if (state.dead || (ev.button !== 0 && ev.button !== 1)) { return; }
      var pt = toScene(ev);
      el.edOv.setPointerCapture && el.edOv.setPointerCapture(ev.pointerId);
      if (ev.button === 1 || state.tool === 'hand' || state.space) {
        state.drag = { type: 'pan', x: ev.clientX, y: ev.clientY, sl: el.edStage.scrollLeft, st: el.edStage.scrollTop }; el.edOv.style.cursor = 'grabbing'; ev.preventDefault(); return;
      }
      var h = handleAt(pt), e = one();
      if (h && e) {
        var p0 = E().cloneEl(e);
        if (h === 'rot') { state.drag = { type: 'rotate', id: e.id, p0: p0 }; }
        else if (h === 'l1' || h === 'l2') { state.drag = { type: 'lineend', id: e.id, which: h === 'l1' ? 1 : 2 }; }
        else { state.drag = { type: 'resize', id: e.id, p0: p0, handle: h }; }
        state.drag.moved = false; return;
      }
      var hit = E().pick(state.sc, pt.x, pt.y, 6 / state.s);
      if (hit) {
        if (ev.shiftKey) { var i = state.sel.indexOf(hit.id); if (i > -1) { state.sel.splice(i, 1); } else { state.sel.push(hit.id); } select(state.sel); }
        else if (state.sel.indexOf(hit.id) < 0) { select([hit.id]); }
        var orig = {}; selected().forEach(function (x) { if (!x.locked) { orig[x.id] = E().cloneEl(x); } });
        state.drag = { type: 'move', start: pt, orig: orig, moved: false, ids: Object.keys(orig) };
      } else if (!ev.shiftKey && state.sel.length) { select([]); }
    }
    function onMove(ev) {
      if (state.dead) { return; }
      var d = state.drag, pt = toScene(ev);
      if (!d) {
        var h = handleAt(pt), hit = h ? null : E().pick(state.sc, pt.x, pt.y, 6 / state.s);
        el.edOv.style.cursor = state.tool === 'hand' || state.space ? 'grab' : h === 'rot' ? 'grab' : h ? ({ n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' }[h] || 'crosshair') : hit ? 'move' : 'default';
        var nh = hit ? hit.id : ''; if (nh !== state.hover) { state.hover = nh; schedule(); }
        return;
      }
      if (d.type === 'pan') { el.edStage.scrollLeft = d.sl - (ev.clientX - d.x); el.edStage.scrollTop = d.st - (ev.clientY - d.y); return; }
      var e;
      if (d.type === 'move') {
        var dx = pt.x - d.start.x, dy = pt.y - d.start.y;
        if (!d.moved && Math.abs(dx) * state.s < 3 && Math.abs(dy) * state.s < 3) { return; }
        d.moved = true; state.guides = [];
        if (ev.shiftKey && d.ids.length) { if (Math.abs(dx) > Math.abs(dy)) { dy = 0; } else { dx = 0; } }
        if (!ev.altKey && d.ids.length) {
          var box = E().unionBox(d.ids.map(function (id) { return E().aabb(d.orig[id]); })); box.x += dx; box.y += dy;
          var sn = E().snap(state.sc, d.ids, box, 6 / state.s); dx += sn.dx; dy += sn.dy; state.guides = sn.guides;
        }
        d.ids.forEach(function (id) { var x = byId(id); if (!x) { return; } Object.assign(x, E().cloneEl(d.orig[id])); E().move(x, dx, dy); E().relayout(x); });
      } else {
        e = byId(d.id); if (!e) { return; }
        d.moved = true;
        if (d.type === 'resize') { E().resize(e, d.p0, d.handle, pt, { ratio: ev.shiftKey }); }
        else if (d.type === 'rotate') { E().rotateTo(e, d.p0, pt, ev.shiftKey); }
        else if (d.type === 'lineend') { E().moveLineEnd(e, d.which, pt); }
      }
      renderPropsValues(); schedule();
    }
    function onUp(ev) {
      var d = state.drag; state.drag = null; state.guides = [];
      if (el.edOv.releasePointerCapture) { try { el.edOv.releasePointerCapture(ev.pointerId); } catch (e) { /* not captured */ } }
      if (d && d.type === 'pan') { updateButtons(); return; }
      if (d && d.moved) { commit('drag'); renderProps(); }
      schedule();
    }

    function typing(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); }
    function onKey(ev) {
      if (state.dead || document.querySelector('dialog[open]')) { return; }
      var t = ev.target, mod = ev.ctrlKey || ev.metaKey, k = ev.key;
      if (mod && (k === 's' || k === 'S')) { ev.preventDefault(); save(); return; }
      if (typing(t) && !(t.type === 'range' || t.type === 'checkbox' || t.type === 'color')) { return; }
      if (k === ' ' && !typing(t) && t.tagName !== 'BUTTON') { if (!state.space) { state.space = true; updateButtons(); } ev.preventDefault(); return; }
      if (mod && (k === 'z' || k === 'Z')) { ev.preventDefault(); if (ev.shiftKey) { redo(); } else { undo(); } return; }
      if (mod && (k === 'y' || k === 'Y')) { ev.preventDefault(); redo(); return; }
      if (mod && (k === 'd' || k === 'D')) { ev.preventDefault(); duplicateSel(); return; }
      if (mod && (k === 'a' || k === 'A')) { ev.preventDefault(); select(state.sc.elements.filter(function (x) { return !x.locked && !x.hidden && !E().isBackground(x, state.sc); }).map(function (x) { return x.id; })); return; }
      if (k === 'Delete' || k === 'Backspace') { if (state.sel.length) { ev.preventDefault(); deleteSel(); } return; }
      if (k === 'Escape') { if (state.sel.length) { select([]); } return; }
      var step = ev.shiftKey ? 10 : 1;
      if (k === 'ArrowLeft') { ev.preventDefault(); nudge(-step, 0); } else if (k === 'ArrowRight') { ev.preventDefault(); nudge(step, 0); }
      else if (k === 'ArrowUp') { ev.preventDefault(); nudge(0, -step); } else if (k === 'ArrowDown') { ev.preventDefault(); nudge(0, step); }
      else if (!mod && (k === '+' || k === '=')) { setZoom(state.s * 1.25); } else if (!mod && k === '-') { setZoom(state.s / 1.25); } else if (!mod && k === '0') { fitZoom(); }
    }
    function onKeyUp(ev) { if (ev.key === ' ' && state.space) { state.space = false; updateButtons(); } }

    /* ======================= save / copy / revert ======================= */
    function saveError(err) { DHA.toast('Could not save', (err && err.userMessage) || (DHA.dbMessages && DHA.dbMessages.unknown) || 'Something went wrong.', 'error'); }
    function save() {
      if (!dirty()) { DHA.toast('Nothing to save', 'There are no changes since the last save.', 'info'); return Promise.resolve(); }
      return DHA.ads.saveEdits(state.ad.id, E().serialise(state.sc)).then(function (rec) {
        state.ad = rec; state.savedJson = state.hist.stack[state.hist.idx]; DHA.settings.remove(DRAFT + rec.id);
        updateButtons(); setStatus('Saved'); DHA.toast('Saved', 'Your changes are kept with this design.', 'success');
      }, saveError);
    }
    function saveCopy() {
      var ed = E().serialise(state.sc);
      return DHA.ads.copy(state.ad.id, ed).then(function (rec) {
        DHA.toast('Copy saved', 'Your edits are now in a new design. The original keeps its last saved state.', 'success');
        state.skipDraft = true; DHA.settings.remove(DRAFT + state.ad.id); DHA.navigate('editor', { ad: rec.id });
      }, saveError);
    }
    function revert() {
      DHA.confirm({ title: 'Go back to the original design?', message: 'Every change you made by hand to this design is thrown away and it is drawn again from its style. Other designs are not touched.', confirmText: 'Discard my edits', cancelText: 'Keep editing', danger: true }).then(function (yes) {
        if (!yes) { return; }
        return DHA.ads.clearEdits(state.ad.id).then(function () { state.skipDraft = true; DHA.settings.remove(DRAFT + state.ad.id); window.removeEventListener('hashchange', leave); leave(); DHA.toast('Original design restored', 'Your hand edits were removed from this design.', 'success'); DHA.navigate('editor', { ad: state.ad.id }); }, saveError);
      });
    }

    /* ======================= start ======================= */
    return DHA.ads.list().then(function (all) {
      state.all = all || [];
      return DHA.scene.ensureFonts();
    }).then(function () {
      if (!adId) { return showChooser(); }
      return load();
    });
  };
})();
