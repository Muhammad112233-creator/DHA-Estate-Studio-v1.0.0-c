/* ==========================================================================
   DHA Estate Studio - generate.js
   The Generate Advertisement view (Stage 9).

   Shows three genuinely different designs for one property:
     A Premium Luxury   B Modern Professional   C Minimal Elegant
   Each is a different composition (different style), picked by the layout
   engine's rules. For each design the person can:
     Preview     large view, with the three sizes
     Select      keep it (saved in the "ads" store, needs a saved property)
     Edit        keep it and open it in the Design Editor (Stage 10)
     Regenerate  try another composition of the same character
     Duplicate   copy it, to try another direction without losing this one
   Export (Stage 11) keeps the design like Select does, then opens the export dialog.
   "Edit details" opens the property form.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  var esc = function (s) { return DHA.esc(s); };
  var T = function () { return DHA.templates; };
  var L = function () { return DHA.layout; };
  var MAX_CARDS = 9;
  var KEY_SOURCE = 'generate.source', KEY_FORMAT = 'templates.format', KEY_AUTO = 'templates.autoCover', KEY_DEFAULT = 'templates.default';

  function openDialog(html, cls) {
    var d = document.createElement('dialog');
    d.className = 'dialog ' + (cls || '');
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('close', function () { if (d.parentNode) { d.parentNode.removeChild(d); } });
    d.addEventListener('mousedown', function (e) { if (e.target === d) { d.close(); } });
    d.showModal();
    return d;
  }

  DHA.views.generate = function (root) {
    var P = DHA.property, SAMPLES = DHA.adContent.SAMPLES;
    var q = DHA.params();
    var state = {
      source: q.get('id') ? 'prop:' + q.get('id') : (q.get('draft') ? 'draft' : DHA.settings.get(KEY_SOURCE, '')),
      format: T().format(DHA.settings.get(KEY_FORMAT, 'story')).id,
      auto: DHA.settings.get(KEY_AUTO, true) !== false,
      props: [], draft: null, res: null, content: null, loaded: null, plan: null,
      cards: [], serial: 0, selected: {}, token: 0, dlg: null, saved: []
    };

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Generate Advertisement</div>' +
      '<h1 id="viewTitle" tabindex="-1">Three designs for one property</h1>' +
      '<p>Premium Luxury, Modern Professional and Minimal Elegant are different layouts, not recoloured copies. Choose one, regenerate it, or copy it to try another direction.</p></div></div>' +
      '<div class="card card-pad tpl-controls">' +
        '<div class="field"><label for="genSource">Property</label><select class="input" id="genSource"></select></div>' +
        '<div class="field"><span class="field-label" id="genFmtLbl">Format</span><div class="tpl-seg" role="group" aria-labelledby="genFmtLbl" id="genFormats"></div></div>' +
        '<div class="gen-bar"><button type="button" class="btn btn-outline btn-sm" id="genAll">' + DHA.icon('rotate-cw', 16) + 'Regenerate all three</button>' +
        '<a class="btn btn-ghost btn-sm" id="genEdit" href="#/create">' + DHA.icon('pencil', 16) + 'Edit details</a></div>' +
      '</div>' +
      '<div class="tpl-notes" id="genNotes" role="status" aria-live="polite"></div>' +
      '<div class="gen-grid" id="genGrid" aria-live="polite"></div>' +
      '<section class="gen-saved" id="genSaved" hidden><h2 class="card-title">Designs you chose for this property</h2><p class="card-sub">Kept on this device. <a href="#/history">Advertisement History</a> lists every design you have chosen.</p><div class="gen-saved-list" id="genSavedList"></div></section>' +
      '<p class="gen-foot"><strong>Edit</strong> keeps the design and opens it in the Design Editor, where you can change it by hand. <strong>Export</strong> saves the design as a PNG, JPG or PDF file. "Edit details" changes the facts of the property.</p>';

    var elSource = DHA.$('#genSource', root), elFormats = DHA.$('#genFormats', root), elNotes = DHA.$('#genNotes', root), grid = DHA.$('#genGrid', root),
      elSaved = DHA.$('#genSaved', root), elSavedList = DHA.$('#genSavedList', root), elEdit = DHA.$('#genEdit', root), elAll = DHA.$('#genAll', root);

    elFormats.innerHTML = T().FORMATS.map(function (f) {
      return '<button type="button" class="map-chip" data-fmt="' + f.id + '" aria-pressed="false">' + esc(f.label) + ' <span>' + f.w + '×' + f.h + '</span></button>';
    }).join('');

    /* ---------- sources ---------- */
    function propertyId() { return state.source.indexOf('prop:') === 0 ? state.source.slice(5) : ''; }
    function sourceOptions() {
      var html = '';
      if (state.props.length) { html += '<optgroup label="Saved properties">' + state.props.map(function (r) { return '<option value="prop:' + esc(r.id) + '">' + esc(r.title || 'Untitled property') + (r.location ? ' · ' + esc(r.location) : '') + '</option>'; }).join('') + '</optgroup>'; }
      if (state.draft) { html += '<optgroup label="Current draft"><option value="draft">Your unsaved draft from Create Advertisement</option></optgroup>'; }
      html += '<optgroup label="Sample data (never saved)">' + SAMPLES.map(function (s) { return '<option value="sample:' + s.id + '">' + esc(s.label) + '</option>'; }).join('') + '</optgroup>';
      return html;
    }
    function resolveRaw(src) {
      if (src.indexOf('sample:') === 0) { var s = SAMPLES.filter(function (x) { return x.id === src.slice(7); })[0]; return s ? { raw: Object.assign(P.blank(), s.raw), kind: 'sample', label: s.label } : null; }
      if (src === 'draft') { return state.draft ? { raw: state.draft, kind: 'draft', label: 'your draft' } : null; }
      if (src.indexOf('prop:') === 0) { var r = state.props.filter(function (x) { return x.id === src.slice(5); })[0]; return r ? { raw: P.sanitizeRaw(r.data), kind: 'saved', label: r.title || 'this property', id: r.id } : null; }
      return null;
    }

    /* ---------- drawing ---------- */
    function defaultId() { var id = DHA.settings.get(KEY_DEFAULT, ''); return T().style(id) ? id : ''; }
    function baseOrder() { return state.loaded ? (state.auto && state.plan.photos.changed ? state.plan.photos.order : state.loaded.info.photoIds.slice()) : []; }
    function assetsFor(card) {
      var base = baseOrder(), ord = L().rotateCover(base, card.cover || 0);
      return card.cover || (state.auto && state.plan.photos.changed) ? T().applyPhotoOrder(state.loaded, ord) : state.loaded;
    }
    function photoIdsFor(card) { var a = assetsFor(card); return (a.info.photoIds || []).slice(); }
    function drawCard(card, width, content, loaded) {
      var use = loaded || assetsFor(card);
      var sc = T().build(card.styleId, state.format, content || state.content, use.info);
      return DHA.scene.toCanvas(sc, use.assets, width);
    }
    function widthFor() { return state.format === 'landscape' ? 640 : state.format === 'square' ? 460 : 380; }

    function slotInfo(slot) { return L().VARIATIONS.filter(function (v) { return v.slot === slot; })[0]; }
    function rank(id) { return state.plan.ranked.filter(function (r) { return r.id === id; })[0]; }
    function shownIds(except) { return state.cards.filter(function (c) { return c.key !== except; }).map(function (c) { return c.styleId; }); }

    function savedFor(card) {
      var ids = photoIdsFor(card).join(',');
      return state.saved.filter(function (a) { return a.styleId === card.styleId && a.formatId === state.format && (a.photoIds || []).join(',') === ids; })[0] || null;
    }

    function cardHtml(c) {
      var v = slotInfo(c.slot), st = T().style(c.styleId), r = rank(c.styleId), saved = savedFor(c);
      var line = r.why.length ? r.why.slice(0, 2).join('. ') + '.' : (r.warn[0] ? r.warn[0] + '.' : '');
      return '<article class="card gen-card' + (saved ? ' is-chosen' : '') + '" data-key="' + c.key + '">' +
        '<header class="gen-head"><span class="gen-slot" aria-hidden="true">' + esc(c.slot) + '</span><div><h2>' + esc(v.name) + (c.copy ? ' <small>(copy)</small>' : '') + '</h2>' +
        '<p>' + esc(st.num + '. ' + st.name) + ' · ' + r.match + '% match</p></div>' + (saved ? '<span class="badge badge-success">' + DHA.icon('circle-check', 14) + 'Chosen</span>' : '') + '</header>' +
        '<button type="button" class="tpl-thumb" data-act="preview" aria-label="Open a large preview of ' + esc(v.name) + '"><span class="tpl-ph">Drawing…</span></button>' +
        '<div class="gen-body"><p class="gen-blurb">' + esc(v.blurb) + '</p><p class="tpl-why-line' + (r.why.length ? '' : ' is-warn') + '">' + esc(line) + '</p>' +
        '<div class="gen-actions">' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="select">' + DHA.icon('circle-check', 16) + (saved ? 'Chosen' : 'Select') + '</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="edit">' + DHA.icon('pencil', 16) + 'Edit</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="export">' + DHA.icon('download', 16) + 'Export</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="regen">' + DHA.icon('rotate-cw', 16) + 'Regenerate</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="dup"' + (state.cards.length >= MAX_CARDS ? ' disabled title="Up to ' + MAX_CARDS + ' designs at a time"' : '') + '>' + DHA.icon('copy', 16) + 'Duplicate</button>' +
          (c.copy ? '<button type="button" class="btn btn-ghost btn-sm" data-act="drop" aria-label="Remove this copy from the screen">' + DHA.icon('x', 16) + 'Remove copy</button>' : '') +
        '</div></div></article>';
    }

    function paintCard(c) {
      var holder = DHA.$('[data-key="' + c.key + '"] .tpl-thumb', grid); if (!holder) { return; }
      try { var cv = drawCard(c, widthFor()); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', slotInfo(c.slot).name + ' design for ' + (state.content.title || 'the property')); holder.innerHTML = ''; holder.appendChild(cv); }
      catch (e) { holder.innerHTML = '<span class="tpl-ph">This design could not be drawn.</span>'; if (window.console) { console.error('[DHA] generate', c.styleId, e); } }
    }
    function renderGrid() {
      var my = state.token; grid.className = 'gen-grid gen-' + state.format;
      grid.innerHTML = state.cards.map(cardHtml).join(''); DHA.hydrateIcons && DHA.hydrateIcons(grid);
      return state.cards.reduce(function (p, c) {
        return p.then(function () { if (my !== state.token) { return; } return new Promise(function (r) { setTimeout(r, 0); }).then(function () { if (my === state.token) { paintCard(c); } }); });
      }, Promise.resolve());
    }
    function redrawOne(c) {
      var el = DHA.$('[data-key="' + c.key + '"]', grid); if (!el) { return renderGrid(); }
      var tmp = document.createElement('div'); tmp.innerHTML = cardHtml(c); el.replaceWith(tmp.firstChild); DHA.hydrateIcons && DHA.hydrateIcons(grid); paintCard(c);
    }
    function syncFormats() { DHA.$$('[data-fmt]', elFormats).forEach(function (b) { var on = b.getAttribute('data-fmt') === state.format; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }

    /* ---------- notes ---------- */
    function notes() {
      var out = [], info = state.loaded.info, c = state.content, res = state.res;
      if (res.kind === 'sample') { out.push(['info', 'This is labelled sample data. You can try every button, but a design cannot be chosen and kept until it belongs to a saved property.']); }
      else if (res.kind === 'draft') { out.push(['info', 'This is your unsaved draft. Save the property in Create Advertisement to be able to choose and keep a design.']); }
      if (res.kind !== 'sample') {
        if (!info.photos) { out.push(['warn', 'No photo is attached, so a neutral placeholder drawing stands in. Add photos in Edit details for a real result.']); }
        if (info.missing) { out.push(['warn', info.missing + ' attached photo' + (info.missing > 1 ? 's' : '') + ' could not be read and ' + (info.missing > 1 ? 'were' : 'was') + ' left out.']); }
        if (c.family === 'plot' && !info.map) { out.push(['warn', 'No block map is saved for this plot, so the plot design shows a sketch. Crop the block in the DHA Maps Library to use the real map.']); }
        if (state.plan.classification.density === 'sparse' && !c.specs.length && !c.price && !c.contact) { out.push(['warn', 'This property has almost no details yet, so every design will look sparse.']); }
        (info.problems || []).forEach(function (p) { out.push(['warn', p]); });
      }
      elNotes.innerHTML = out.map(function (n) { return '<div class="tpl-note tpl-note-' + n[0] + '">' + DHA.icon(n[0] === 'warn' ? 'circle-alert' : 'info', 18) + '<span>' + esc(n[1]) + '</span></div>'; }).join('');
    }

    /* ---------- loading ---------- */
    /* How different two styles are for THIS property: the mean layout distance over all three sizes. */
    function makeDistance() {
      var cache = {};
      function fp(id, f) { var k = id + '|' + f; if (!cache[k]) { cache[k] = L().fingerprint(T().build(id, f, state.content, state.loaded.info)); } return cache[k]; }
      return function (a, b) { var sum = 0; T().FORMATS.forEach(function (f) { sum += L().layoutDistance(fp(a, f.id), fp(b, f.id)); }); return sum / T().FORMATS.length; };
    }
    function newCards() {
      state.dist = makeDistance();
      var picks = L().variations(state.plan, { distance: state.dist });
      state.cards = picks.map(function (p) { return { key: 'c' + (++state.serial), slot: p.slot, styleId: p.styleId, cover: 0, copy: false }; });
    }
    function loadSource() {
      var my = ++state.token;
      var res = resolveRaw(state.source);
      if (!res) { state.source = state.props.length ? 'prop:' + state.props[0].id : (state.draft ? 'draft' : 'sample:' + SAMPLES[0].id); res = resolveRaw(state.source); }
      elSource.value = state.source; DHA.settings.set(KEY_SOURCE, state.source);
      if (state.loaded) { T().disposeAssets(state.loaded.assets); }
      state.loaded = null; state.res = res; state.brand = DHA.brandStore.snapshot(); state.content = DHA.adContent.build(res.raw, state.brand); state.cards = []; state.saved = [];
      elEdit.setAttribute('href', res.kind === 'saved' ? '#/create?id=' + encodeURIComponent(res.id) : '#/create'); elEdit.hidden = res.kind === 'sample';
      grid.setAttribute('aria-busy', 'true');
      var pending = res.kind === 'sample' ? T().loadAssets(Object.assign({}, res.raw, { photos: '' }), { maxSide: 1400, map: false, brand: state.brand }) : T().loadAssets(res.raw, { maxSide: 1400, brand: state.brand });
      return pending.then(function (a) {
        if (my !== state.token) { T().disposeAssets(a.assets); return false; }
        return DHA.layout.analyse(res.raw, { map: a.info.map, photos: a.info.photos, defaultId: defaultId() }).then(function (plan) {
          if (my !== state.token) { T().disposeAssets(a.assets); return false; }
          state.loaded = a; state.plan = plan; newCards(); notes();
          return loadSaved().then(function () { return my === state.token; });
        });
      }).then(function (ok) { grid.removeAttribute('aria-busy'); return ok; });
    }
    function loadSaved() {
      var pid = state.res && state.res.kind === 'saved' ? state.res.id : '';
      if (!pid) { state.saved = []; renderSaved(); return Promise.resolve(); }
      return DHA.ads.listForProperty(pid).then(function (list) { state.saved = list; renderSaved(); }, function () { state.saved = []; renderSaved(); });
    }

    /* ---------- chosen designs ---------- */
    function renderSaved() {
      elSaved.hidden = !state.saved.length;
      if (!state.saved.length) { elSavedList.innerHTML = ''; return; }
      elSavedList.innerHTML = state.saved.map(function (a) {
        var st = T().style(a.styleId);
        return '<div class="gen-saved-item" data-ad="' + esc(a.id) + '"><span class="gen-saved-thumb" aria-hidden="true"></span><div><strong>' + esc((a.variation ? a.variation + ' · ' : '') + (a.variationName || '')) + '</strong>' +
          '<span>' + esc(st ? st.name : a.styleId) + ' · ' + esc(T().format(a.formatId).label) + (a.edited ? ' · edited by hand' : '') + '</span></div>' +
          '<a class="btn btn-outline btn-sm" href="#/editor?ad=' + encodeURIComponent(a.id) + '">' + DHA.icon('pencil', 14) + 'Edit</a>' +
          '<button type="button" class="btn btn-outline btn-sm" data-exp="' + esc(a.id) + '">' + DHA.icon('download', 14) + 'Export</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-del="' + esc(a.id) + '">' + DHA.icon('x', 14) + 'Remove</button></div>';
      }).join('');
      DHA.hydrateIcons && DHA.hydrateIcons(elSavedList);
      var my = state.token;
      state.saved.forEach(function (a) {
        var holder = DHA.$('[data-ad="' + a.id + '"] .gen-saved-thumb', elSavedList); if (!holder || !state.loaded) { return; }
        setTimeout(function () {
          if (my !== state.token || !state.loaded) { return; }
          DHA.ads.sceneFor(a, { maxSide: 400 }).then(function (p) {   // drawn from the saved design, with the brand it was made with
            if (my === state.token && !holder.firstChild) { try { holder.appendChild(DHA.scene.toCanvas(p.scene, Object.assign({}, p.assets), 120)); } catch (e) { /* no thumbnail */ } }
            p.dispose();
          }).catch(function () { /* a missing thumbnail never blocks the list */ });
        }, 0);
      });
    }

    /* ---------- actions ---------- */
    function find(key) { return state.cards.filter(function (c) { return c.key === key; })[0]; }

    function regenerate(c) {
      var next = L().nextInSlot(state.plan, c.slot, c.styleId, shownIds(c.key).concat([c.styleId]), { distance: state.dist });
      if (next !== c.styleId) { c.styleId = next; return 'style'; }
      if (state.loaded.info.photos >= 2) { c.cover = (c.cover || 0) + 1; return 'cover'; }
      return '';
    }
    function select(c) {
      if (state.res.kind !== 'saved') { DHA.toast('Save the property first', 'A design can be kept only for a saved property. Use Create Advertisement, then come back.', 'info'); return; }
      var v = slotInfo(c.slot);
      DHA.ads.save({ propertyId: state.res.id, title: state.content.title, variation: c.slot, variationName: v.name, styleId: c.styleId, formatId: state.format, photoIds: photoIdsFor(c), data: state.res.raw, brand: state.brand })
        .then(function (rec) {
          DHA.toast(rec.replaced ? 'Already chosen' : 'Design chosen', v.name + ' is kept for this property.', 'success');
          return loadSaved().then(function () { renderGrid(); });
        }, function (err) { DHA.toast('Could not keep the design', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
    }

    /* Keeps the design (like Select) and opens it in the Design Editor. */
    function edit(c) {
      if (state.res.kind !== 'saved') { DHA.toast('Save the property first', 'A design can be edited only for a saved property. Use Create Advertisement, then come back.', 'info'); return; }
      var v = slotInfo(c.slot);
      DHA.ads.save({ propertyId: state.res.id, title: state.content.title, variation: c.slot, variationName: v.name, styleId: c.styleId, formatId: state.format, photoIds: photoIdsFor(c), data: state.res.raw, brand: state.brand })
        .then(function (rec) { DHA.navigate('editor', { ad: rec.id }); }, function (err) { DHA.toast('Could not open the editor', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
    }

    /* Keeps the design (like Select) and opens the export dialog for it. */
    function exportCard(c) {
      if (state.res.kind !== 'saved') { DHA.toast('Save the property first', 'A design can be exported only for a saved property. Use Create Advertisement, then come back.', 'info'); return; }
      var v = slotInfo(c.slot);
      DHA.ads.save({ propertyId: state.res.id, title: state.content.title, variation: c.slot, variationName: v.name, styleId: c.styleId, formatId: state.format, photoIds: photoIdsFor(c), data: state.res.raw, brand: state.brand })
        .then(function (rec) { DHA.exporter.open({ ad: rec, onDone: function () { loadSaved().then(renderGrid); } }); },
          function (err) { DHA.toast('Could not export', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
    }

    function openPreview(key) {
      var idx = state.cards.map(function (c) { return c.key; }).indexOf(key);
      var dlg = openDialog('<div class="dialog-body tpl-dlg"><div class="map-prev-head"><div><h2 class="dialog-title" id="gdTitle"></h2><p class="card-sub" id="gdSub"></p></div>' +
        '<button type="button" class="icon-btn" data-gd="close" aria-label="Close preview">' + DHA.icon('x', 18) + '</button></div>' +
        '<div class="tpl-dlg-fmt" id="gdFmt" role="group" aria-label="Format"></div><div class="tpl-dlg-stage" id="gdStage"></div>' +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-gd="prev">' + DHA.icon('chevron-left', 16) + 'Previous</button>' +
        '<button type="button" class="btn btn-outline" data-gd="next">Next' + DHA.icon('chevron-right', 16) + '</button>' +
        '<button type="button" class="btn btn-outline" data-gd="edit">' + DHA.icon('pencil', 16) + 'Edit</button>' +
        '<button type="button" class="btn btn-outline" data-gd="export">' + DHA.icon('download', 16) + 'Export</button>' +
        '<button type="button" class="btn btn-gold" data-gd="select">' + DHA.icon('circle-check', 16) + 'Select this design</button></div></div>', 'dialog-wide');
      state.dlg = dlg; var stage = DHA.$('#gdStage', dlg);
      function show() {
        var c = state.cards[idx], v = slotInfo(c.slot), st = T().style(c.styleId), f = T().format(state.format);
        DHA.$('#gdTitle', dlg).textContent = v.name + (c.copy ? ' (copy)' : ''); DHA.$('#gdSub', dlg).textContent = st.num + '. ' + st.name;
        DHA.$('#gdFmt', dlg).innerHTML = T().FORMATS.map(function (x) { return '<button type="button" class="map-chip' + (x.id === f.id ? ' is-on' : '') + '" data-gd-fmt="' + x.id + '" aria-pressed="' + (x.id === f.id) + '">' + esc(x.label) + '</button>'; }).join('');
        stage.innerHTML = '';
        try { var cv = drawCard(c, f.id === 'landscape' ? 1280 : 720); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', v.name + ' large preview'); stage.appendChild(cv); } catch (e) { stage.textContent = 'This design could not be drawn.'; }
        stage.className = 'tpl-dlg-stage tpl-dlg-' + f.id;
      }
      dlg.addEventListener('click', function (e) {
        var b = e.target.closest('[data-gd],[data-gd-fmt]'); if (!b) { return; }
        var n = state.cards.length;
        if (b.hasAttribute('data-gd-fmt')) { state.format = b.getAttribute('data-gd-fmt'); DHA.settings.set(KEY_FORMAT, state.format); syncFormats(); show(); return; }
        var a = b.getAttribute('data-gd');
        if (a === 'close') { dlg.close(); } else if (a === 'prev') { idx = (idx + n - 1) % n; show(); } else if (a === 'next') { idx = (idx + 1) % n; show(); } else if (a === 'select') { select(state.cards[idx]); } else if (a === 'edit') { dlg.close(); edit(state.cards[idx]); } else if (a === 'export') { exportCard(state.cards[idx]); }
      });
      dlg.addEventListener('keydown', function (e) { var n = state.cards.length; if (e.key === 'ArrowLeft') { idx = (idx + n - 1) % n; show(); } else if (e.key === 'ArrowRight') { idx = (idx + 1) % n; show(); } });
      dlg.addEventListener('close', function () { state.dlg = null; renderGrid(); });
      show();
    }

    root.addEventListener('click', function (e) {
      var f = e.target.closest('[data-fmt]');
      if (f) { state.format = f.getAttribute('data-fmt'); DHA.settings.set(KEY_FORMAT, state.format); syncFormats(); renderGrid(); return; }
      var ex = e.target.closest('[data-exp]');
      if (ex) {
        var adx = state.saved.filter(function (a) { return a.id === ex.getAttribute('data-exp'); })[0];
        if (adx) { DHA.exporter.open({ ad: adx }); }
        return;
      }
      var del = e.target.closest('[data-del]');
      if (del) {
        var ad = state.saved.filter(function (a) { return a.id === del.getAttribute('data-del'); })[0]; if (!ad) { return; }
        DHA.confirm({ title: 'Remove this chosen design?', message: 'The design is removed from the list for this property. The property itself and its photos are not touched, and you can generate and choose the design again at any time.', confirmText: 'Remove design', cancelText: 'Keep it', danger: true }).then(function (yes) {
          if (!yes) { return; }
          return DHA.ads.remove(ad.id).then(function () { DHA.toast('Design removed', '', 'success'); return loadSaved().then(renderGrid); }, function (err) { DHA.toast('Could not remove', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
        });
        return;
      }
      var b = e.target.closest('[data-act]'); if (!b) { return; }
      var card = b.closest('[data-key]'), c = card && find(card.getAttribute('data-key')); if (!c) { return; }
      var act = b.getAttribute('data-act');
      if (act === 'preview') { openPreview(c.key); }
      else if (act === 'select') { select(c); }
      else if (act === 'edit') { edit(c); }
      else if (act === 'export') { exportCard(c); }
      else if (act === 'regen') {
        var how = regenerate(c);
        if (!how) { DHA.toast('Nothing else fits', 'This design is the only composition of its kind that suits this property. Try another size or Edit details.', 'info'); return; }
        redrawOne(c);
      } else if (act === 'dup') {
        if (state.cards.length >= MAX_CARDS) { return; }
        var i = state.cards.indexOf(c), copy = { key: 'c' + (++state.serial), slot: c.slot, styleId: c.styleId, cover: c.cover, copy: true };
        state.cards.splice(i + 1, 0, copy); renderGrid().then(function () { var el = DHA.$('[data-key="' + copy.key + '"] .btn', grid); if (el) { el.focus({ preventScroll: false }); } });
        DHA.toast('Design copied', 'Regenerate the copy to explore another direction.', 'success');
      } else if (act === 'drop') {
        state.cards.splice(state.cards.indexOf(c), 1); renderGrid();
      }
    });
    elAll.addEventListener('click', function () {
      state.cards.forEach(function (c) { if (!c.copy) { regenerate(c); } });
      renderGrid(); DHA.toast('Regenerated', 'Each design now uses another composition of its kind.', 'success');
    });
    elSource.addEventListener('change', function () {
      state.source = elSource.value; DHA.settings.set(KEY_SOURCE, state.source);
      loadSource().then(function (ok) { if (ok) { return renderGrid(); } });
    });

    /* ---------- start ---------- */
    syncFormats();
    var draftRaw = DHA.settings.get('draft', null);
    if (draftRaw) { var dr = P.sanitizeRaw(draftRaw); if (P.hasContent(dr) && dr.type && dr.purpose) { state.draft = dr; } }
    return Promise.all([DHA.properties.list().catch(function () { return []; }), DHA.scene.ensureFonts()]).then(function (r) {
      state.props = (r[0] || []).filter(function (x) { return x && x.data && x.type && x.purpose; });
      elSource.innerHTML = sourceOptions();
      return loadSource();
    }).then(function (ok) { if (ok) { return renderGrid(); } });
  };
})();
