/* ==========================================================================
   DHA Estate Studio - templates-view.js
   The Advertisement Templates gallery (Stage 7).
   - twelve live previews drawn by the scene engine, never static pictures
   - preview any style on a saved property, your current draft or labelled sample data
   - story / square / landscape formats
   - choose a default style (kept in this browser; used by later stages)
   Export arrives in Stage 11 and three-variation generation in Stage 9, so
   nothing here pretends to do either.
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  var esc = function (s) { return DHA.esc(s); };
  var T = function () { return DHA.templates; };

  var KEY_SOURCE = 'templates.source', KEY_FORMAT = 'templates.format', KEY_DEFAULT = 'templates.default', KEY_SORT = 'templates.sort', KEY_AUTO = 'templates.autoCover';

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

  DHA.views.templates = function (root) {
    var P = DHA.property, SAMPLES = DHA.adContent.SAMPLES;
    var state = {
      source: DHA.settings.get(KEY_SOURCE, 'sample:' + SAMPLES[0].id),
      format: T().format(DHA.settings.get(KEY_FORMAT, 'story')).id,
      props: [], draft: null,
      content: null, info: { photos: 0, map: false, marker: null }, assets: {}, loaded: null, res: null, plan: null,
      sort: DHA.settings.get(KEY_SORT, 'match') === 'num' ? 'num' : 'match', auto: DHA.settings.get(KEY_AUTO, true) !== false,
      token: 0, dlg: null
    };

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Advertisement Templates</div>' +
      '<h1 id="viewTitle" tabindex="-1">Twelve premium design styles</h1>' +
      '<p>Every preview below is drawn live from the property you choose. Nothing is left blank: a missing field simply does not appear.</p></div></div>' +
      '<div class="card card-pad tpl-controls">' +
        '<div class="field"><label for="tplSource">Preview with</label><select class="input" id="tplSource"></select></div>' +
        '<div class="field"><label for="tplSort">Order styles by</label><select class="input" id="tplSort"><option value="match">Best match first</option><option value="num">Style number</option></select></div>' +
        '<div class="field"><span class="field-label" id="tplFmtLbl">Format</span><div class="tpl-seg" role="group" aria-labelledby="tplFmtLbl" id="tplFormats"></div></div>' +
        '<label class="tpl-check" id="tplAutoWrap" hidden><input type="checkbox" id="tplAuto"><span><strong>Let the layout engine choose the cover photo</strong><small id="tplAutoHint"></small></span></label>' +
      '</div>' +
      '<section class="card card-pad tpl-reco" id="tplReco" aria-live="polite" hidden></section>' +
      '<div class="tpl-notes" id="tplNotes" role="status" aria-live="polite"></div>' +
      '<div class="tpl-grid" id="tplGrid"></div>';

    var elSort = DHA.$('#tplSort', root), elAuto = DHA.$('#tplAuto', root), elAutoWrap = DHA.$('#tplAutoWrap', root), elReco = DHA.$('#tplReco', root), elSource = DHA.$('#tplSource', root), elFormats = DHA.$('#tplFormats', root), elNotes = DHA.$('#tplNotes', root), grid = DHA.$('#tplGrid', root);

    elFormats.innerHTML = T().FORMATS.map(function (f) {
      return '<button type="button" class="map-chip" data-fmt="' + f.id + '" aria-pressed="false">' + esc(f.label) + ' <span>' + f.w + '×' + f.h + '</span></button>';
    }).join('');

    function defaultId() { var id = DHA.settings.get(KEY_DEFAULT, ''); return T().style(id) ? id : ''; }

    /* ---------- source list ---------- */
    function sourceOptions() {
      var html = '<optgroup label="Sample data (never saved)">' + SAMPLES.map(function (s) { return '<option value="sample:' + s.id + '">' + esc(s.label) + '</option>'; }).join('') + '</optgroup>';
      if (state.draft) { html += '<optgroup label="Current draft"><option value="draft">Your unsaved draft from Create Advertisement</option></optgroup>'; }
      if (state.props.length) {
        html += '<optgroup label="Saved properties">' + state.props.map(function (r) { return '<option value="prop:' + esc(r.id) + '">' + esc(r.title || 'Untitled property') + (r.location ? ' · ' + esc(r.location) : '') + '</option>'; }).join('') + '</optgroup>';
      }
      return html;
    }
    function resolveRaw(src) {
      if (src.indexOf('sample:') === 0) {
        var s = SAMPLES.filter(function (x) { return x.id === src.slice(7); })[0];
        return s ? { raw: Object.assign(P.blank(), s.raw), sample: true, label: s.label } : null;
      }
      if (src === 'draft') { return state.draft ? { raw: state.draft, sample: false, label: 'your draft' } : null; }
      if (src.indexOf('prop:') === 0) {
        var r = state.props.filter(function (x) { return x.id === src.slice(5); })[0];
        return r ? { raw: P.sanitizeRaw(r.data), sample: false, label: r.title || 'this property' } : null;
      }
      return null;
    }

    /* ---------- build content and assets for the chosen source ---------- */
    function applyOrder() {
      var pl = state.plan, use = state.auto && pl && pl.photos && pl.photos.changed ? T().applyPhotoOrder(state.loaded, pl.photos.order) : state.loaded;
      state.assets = use.assets; state.info = use.info;
    }
    function replan() {
      var old = state.plan, p = DHA.layout.plan(state.content, state.res.raw, T().STYLES, { photos: state.loaded.info.photos, map: state.loaded.info.map, defaultId: defaultId() });
      p.photos = old ? old.photos : { order: [], changed: false, reasons: [] }; p.content = state.content; state.plan = p;
    }
    function loadSource() {
      var my = ++state.token;
      var res = resolveRaw(state.source);
      if (!res) { state.source = 'sample:' + SAMPLES[0].id; elSource.value = state.source; res = resolveRaw(state.source); }
      elSource.value = state.source;
      if (state.loaded) { T().disposeAssets(state.loaded.assets); }
      state.loaded = null; state.assets = {}; state.res = res;
      state.brand = DHA.brandStore.snapshot();
      state.content = DHA.adContent.build(res.raw, state.brand);
      state.info = { photos: 0, map: false, marker: null };
      var pending = res.sample ? T().loadAssets(Object.assign({}, res.raw, { photos: '' }), { maxSide: 1400, map: false, brand: state.brand }) : T().loadAssets(res.raw, { maxSide: 1400, brand: state.brand });
      return pending.then(function (a) {
        if (my !== state.token) { T().disposeAssets(a.assets); return false; }
        return DHA.layout.analyse(res.raw, { map: a.info.map, photos: a.info.photos, defaultId: defaultId() }).then(function (plan) {
          if (my !== state.token) { T().disposeAssets(a.assets); return false; }
          state.loaded = a; state.plan = plan; applyOrder();
          notes(res, a.info); recommend();
          return true;
        });
      });
    }
    function recommend() {
      var pl = state.plan, best = pl.ranked[0], st = T().style(best.id), many = state.loaded.info.photos >= 2;
      elAutoWrap.hidden = !many; elAuto.checked = state.auto;
      DHA.$('#tplAutoHint', root).textContent = many ? pl.photos.reasons[0] + '. Only the preview changes; your saved photo order is not touched.' : '';
      elReco.hidden = false;
      elReco.innerHTML = '<div class="tpl-reco-main"><div class="eyebrow">Recommended for this property</div><h2 class="card-title">' + esc(st.num + '. ' + st.name) + '</h2>' +
        '<ul class="tpl-reco-list">' + best.why.slice(0, 4).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul>' +
        (best.warn.length ? '<p class="tpl-reco-warn">' + DHA.icon('circle-alert', 16) + '<span>' + esc(best.warn.join('. ')) + '.</span></p>' : '') + '</div>' +
        '<div class="tpl-reco-side"><p class="card-sub">' + pl.notes.map(esc).join(' ') + '</p>' +
        '<button type="button" class="btn btn-gold btn-sm" data-open="' + best.id + '">' + DHA.icon('eye', 16) + 'Preview recommended style</button></div>';
      DHA.hydrateIcons && DHA.hydrateIcons(elReco);
    }
    function notes(res, info) {
      var c = state.content, out = [];
      if (res.sample) { out.push(['info', 'This is labelled sample data, so you can compare the styles. It is not saved anywhere.']); }
      else {
        if (!info.photos) { out.push(['warn', 'No photo is attached to ' + res.label + ', so a neutral placeholder drawing stands in. Add photos in the Create form to see the real result.']); }
        if (info.missing) { out.push(['warn', info.missing + ' attached photo' + (info.missing > 1 ? 's' : '') + ' could not be read and ' + (info.missing > 1 ? 'were' : 'was') + ' left out.']); }
        if (c.family === 'plot' && !info.map) { out.push(['warn', 'No block map is saved for this plot, so the Plot style shows a simple sketch. Crop the block in the DHA Maps Library to use the real map.']); }
        if (c.isEmpty || (!c.specs.length && !c.price && !c.contact && !c.locationLine)) { out.push(['warn', 'This property has almost no details yet (no location, size, price or contact), so the previews are nearly empty.']); }
        (info.problems || []).forEach(function (p) { out.push(['warn', p]); });
      }
      elNotes.innerHTML = out.map(function (n) { return '<div class="tpl-note tpl-note-' + n[0] + '">' + DHA.icon(n[0] === 'warn' ? 'circle-alert' : 'info', 18) + '<span>' + esc(n[1]) + '</span></div>'; }).join('');
    }

    /* ---------- drawing ---------- */
    function draw(styleId, formatId, width) {
      var sc = T().build(styleId, formatId, state.content, state.info);
      return DHA.scene.toCanvas(sc, state.assets, width);
    }

    function renderGrid() {
      var my = state.token, f = T().format(state.format), def = defaultId();
      grid.className = 'tpl-grid tpl-' + f.id;
      var rk = {}; state.plan.ranked.forEach(function (r) { rk[r.id] = r; });
      var list = T().STYLES.slice();
      if (state.sort === 'match') { list.sort(function (a, b) { return rk[a.id].rank - rk[b.id].rank; }); }
      grid.innerHTML = list.map(function (s) {
        var r = rk[s.id], line = r.why.length ? r.why[0] : (r.warn[0] || '');
        return '<article class="card tpl-card" data-style="' + s.id + '">' +
          '<button type="button" class="tpl-thumb" data-open="' + s.id + '" aria-label="Open a large preview of ' + esc(s.name) + '"><span class="tpl-ph">Drawing…</span></button>' +
          '<div class="tpl-meta"><div class="tpl-name"><span class="tpl-num">' + s.num + '</span><h2>' + esc(s.name) + '</h2></div>' +
          '<p class="tpl-mood">' + esc(s.mood) + '</p>' +
          '<p class="tpl-why-line' + (r.why.length ? '' : ' is-warn') + '">' + esc(line) + '</p>' +
          '<div class="tpl-tags"><span class="tpl-sw">' + s.swatch.map(function (c) { return '<i style="background:' + esc(c) + '"></i>'; }).join('') + '</span>' +
          '<span class="tpl-font">' + esc(s.fonts) + '</span>' +
          '<span class="badge ' + (r.rank === 1 ? 'badge-success' : '') + ' tpl-match" title="How well this style fits what you entered. It is a guide, not a rule.">' + (r.rank === 1 ? 'Recommended · ' : '') + r.match + '% match</span>' +
          (def === s.id ? '<span class="badge badge-gold">Default</span>' : '') + '</div>' +
          '<div class="tpl-actions"><button type="button" class="btn btn-outline btn-sm" data-open="' + s.id + '">' + DHA.icon('eye', 16) + 'Preview</button>' +
          '<button type="button" class="btn btn-sm ' + (def === s.id ? 'btn-gold' : 'btn-outline') + '" data-default="' + s.id + '" aria-pressed="' + (def === s.id) + '">' + DHA.icon('star', 16) + (def === s.id ? 'Default style' : 'Make default') + '</button></div></div></article>';
      }).join('');
      DHA.hydrateIcons && DHA.hydrateIcons(grid);
      /* draw one by one so the page stays responsive */
      var w = f.id === 'landscape' ? 640 : 380;
      return list.reduce(function (p, s) {
        return p.then(function () {
          if (my !== state.token || f.id !== state.format) { return; }
          return new Promise(function (r) { setTimeout(r, 0); }).then(function () {
            var holder = DHA.$('[data-style="' + s.id + '"] .tpl-thumb', grid); if (!holder) { return; }
            try { var cv = draw(s.id, f.id, w); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', s.name + ' preview'); holder.innerHTML = ''; holder.appendChild(cv); }
            catch (e) { holder.innerHTML = '<span class="tpl-ph">This style could not be drawn.</span>'; if (window.console) { console.error('[DHA] template', s.id, e); } }
          });
        });
      }, Promise.resolve());
    }

    function syncFormats() {
      DHA.$$('[data-fmt]', elFormats).forEach(function (b) { var on = b.getAttribute('data-fmt') === state.format; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }

    /* ---------- large preview ---------- */
    function openPreview(styleId) {
      var idx = T().STYLES.map(function (s) { return s.id; }).indexOf(styleId);
      var dlg = openDialog('<div class="dialog-body tpl-dlg"><div class="map-prev-head"><div><h2 class="dialog-title" id="tdTitle"></h2><p class="card-sub" id="tdMood"></p></div>' +
        '<button type="button" class="icon-btn" data-td="close" aria-label="Close preview">' + DHA.icon('x', 18) + '</button></div>' +
        '<div class="tpl-dlg-fmt" id="tdFmt" role="group" aria-label="Format"></div>' +
        '<div class="tpl-dlg-stage" id="tdStage"></div>' +
        '<div class="tpl-why" id="tdWhy"></div>' +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-td="prev">' + DHA.icon('chevron-left', 16) + 'Previous</button>' +
        '<button type="button" class="btn btn-outline" data-td="next">Next' + DHA.icon('chevron-right', 16) + '</button>' +
        '<button type="button" class="btn btn-gold" data-td="default" id="tdDef"></button></div></div>', 'dialog-wide');
      state.dlg = dlg;
      var stage = DHA.$('#tdStage', dlg);
      function show() {
        var s = T().STYLES[idx], f = T().format(state.format);
        DHA.$('#tdTitle', dlg).textContent = s.num + '. ' + s.name; DHA.$('#tdMood', dlg).textContent = s.mood;
        DHA.$('#tdFmt', dlg).innerHTML = T().FORMATS.map(function (x) { return '<button type="button" class="map-chip' + (x.id === f.id ? ' is-on' : '') + '" data-td-fmt="' + x.id + '" aria-pressed="' + (x.id === f.id) + '">' + esc(x.label) + '</button>'; }).join('');
        var d = defaultId(), btn = DHA.$('#tdDef', dlg);
        btn.innerHTML = DHA.icon('star', 16) + (d === s.id ? 'This is the default' : 'Make default'); btn.disabled = d === s.id;
        stage.innerHTML = '';
        try {
          var cv = draw(s.id, f.id, f.id === 'landscape' ? 1280 : 720); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', s.name + ' large preview'); stage.appendChild(cv);
        } catch (e) { stage.textContent = 'This style could not be drawn.'; }
        stage.className = 'tpl-dlg-stage tpl-dlg-' + f.id;
        var r = state.plan.ranked.filter(function (x) { return x.id === s.id; })[0], tr = DHA.layout.TRAITS[s.id] || {};
        var rows = [['Image placement', tr.image], ['Typography', tr.typography], ['Price placement', tr.price], ['Location placement', tr.location], ['Map', tr.map], ['Contact section', tr.contact], ['Colours', tr.colours]];
        DHA.$('#tdWhy', dlg).innerHTML = '<div><h3>Why ' + (r.rank === 1 ? 'it is recommended' : 'this scored ' + r.match + '%') + '</h3><ul>' +
          r.why.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + r.warn.map(function (w) { return '<li class="is-warn">' + esc(w) + '</li>'; }).join('') + (r.why.length + r.warn.length ? '' : '<li>No strong signals either way.</li>') + '</ul></div>' +
          '<div><h3>How this style is laid out</h3><dl>' + rows.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1] || '') + '</dd>'; }).join('') + '</dl></div>';
      }
      dlg.addEventListener('click', function (e) {
        var b = e.target.closest('[data-td],[data-td-fmt]'); if (!b) { return; }
        var a = b.getAttribute('data-td'), n = T().STYLES.length;
        if (b.hasAttribute('data-td-fmt')) { state.format = b.getAttribute('data-td-fmt'); DHA.settings.set(KEY_FORMAT, state.format); syncFormats(); show(); return; }
        if (a === 'close') { dlg.close(); } else if (a === 'prev') { idx = (idx + n - 1) % n; show(); } else if (a === 'next') { idx = (idx + 1) % n; show(); }
        else if (a === 'default') { setDefault(T().STYLES[idx].id); show(); }
      });
      dlg.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { idx = (idx + T().STYLES.length - 1) % T().STYLES.length; show(); }
        else if (e.key === 'ArrowRight') { idx = (idx + 1) % T().STYLES.length; show(); }
      });
      dlg.addEventListener('close', function () { state.dlg = null; renderGrid(); });
      show();
    }

    function setDefault(id) {
      DHA.settings.set(KEY_DEFAULT, id); replan(); recommend();
      DHA.toast('Default style saved', T().style(id).name + ' will be the starting style for new advertisements.', 'success');
      if (!state.dlg) { renderGrid(); }
    }

    /* ---------- events ---------- */
    root.addEventListener('click', function (e) {
      var o = e.target.closest('[data-open]'); if (o) { openPreview(o.getAttribute('data-open')); return; }
      var d = e.target.closest('[data-default]'); if (d) { var id = d.getAttribute('data-default'); if (defaultId() === id) { DHA.settings.remove(KEY_DEFAULT); replan(); recommend(); renderGrid(); DHA.toast('Default cleared', 'Styles are chosen from the property type again.', 'info'); } else { setDefault(id); } return; }
      var f = e.target.closest('[data-fmt]'); if (f) { state.format = f.getAttribute('data-fmt'); DHA.settings.set(KEY_FORMAT, state.format); syncFormats(); renderGrid(); }
    });
    elSort.value = state.sort;
    elSort.addEventListener('change', function () { state.sort = elSort.value === 'num' ? 'num' : 'match'; DHA.settings.set(KEY_SORT, state.sort); renderGrid(); });
    elAuto.addEventListener('change', function () { state.auto = elAuto.checked; DHA.settings.set(KEY_AUTO, state.auto); applyOrder(); renderGrid(); });
    elSource.addEventListener('change', function () {
      state.source = elSource.value; DHA.settings.set(KEY_SOURCE, state.source);
      grid.setAttribute('aria-busy', 'true');
      loadSource().then(function (ok) { grid.removeAttribute('aria-busy'); if (ok) { return renderGrid(); } });
    });

    /* ---------- start ---------- */
    syncFormats();
    var draftRaw = DHA.settings.get('draft', null);
    if (draftRaw) { var dr = P.sanitizeRaw(draftRaw); if (P.hasContent(dr) && dr.type && dr.purpose) { state.draft = dr; } }
    var ready = DHA.properties && DHA.properties.list ? DHA.properties.list().catch(function () { return []; }) : Promise.resolve([]);
    return Promise.all([ready, T().ensureFonts ? T().ensureFonts() : DHA.scene.ensureFonts()]).then(function (r) {
      state.props = (r[0] || []).filter(function (x) { return x && x.data && x.type && x.purpose; });
      elSource.innerHTML = sourceOptions();
      return loadSource();
    }).then(function (ok) { if (ok) { return renderGrid(); } });
  };
})();
