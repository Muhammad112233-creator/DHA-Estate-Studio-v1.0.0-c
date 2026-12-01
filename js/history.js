/* ==========================================================================
   DHA Estate Studio - history.js  (Stage 12)
   The Advertisement History screen: every design the dealer has chosen, kept
   on this device, with Preview, Edit, Regenerate, Duplicate, Export again and
   Delete. Each record already carries what it needs to be drawn again later:
   the property details (its own copy), the style, the format, the photo order
   (library references), the map (looked up from the saved block region) and
   any hand edits. Nothing here changes a design except Duplicate (adds a copy)
   and Delete (removes one, after a confirmation).
   ========================================================================== */
(function () {
  'use strict';
  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var esc = function (s) { return DHA.esc(s); };
  var T = function () { return DHA.templates; };
  var LC = function () { return DHA.listsCore; };
  var KEY_FORMAT = 'templates.format';

  /* ---------- thumbnails: drawn one at a time, remembered while the page stays open ---------- */
  var cache = {}, cacheKeys = [], queue = [], busy = false;
  function cacheKey(ad, w) { return [ad.id, ad.updatedAt, (ad.photoIds || []).join(','), ad.formatId, ad.styleId, w].join('|'); }
  /* A design that changed (edited, exported) has a new key, so its older pictures can never be shown again:
     drop them at once instead of keeping them (and the page parts they sit in) until the cache fills up. */
  function remember(key, entry, ad) {
    if (ad) {
      cacheKeys = cacheKeys.filter(function (k) {
        var old = cache[k];
        if (old && old.adId === ad.id && old.v !== ad.updatedAt) { delete cache[k]; return false; }
        return true;
      });
      entry.adId = ad.id; entry.v = ad.updatedAt;
    }
    if (!cache[key]) { cacheKeys.push(key); }
    cache[key] = entry;
    while (cacheKeys.length > 60) { delete cache[cacheKeys.shift()]; }
  }
  function pump() {
    if (busy || !queue.length) { return; }
    busy = true;
    var job = queue.shift();
    if (!job.holder.isConnected) { busy = false; setTimeout(pump, 0); return; }
    DHA.ads.sceneFor(job.ad, { maxSide: Math.min(900, job.width * 2) }).then(function (p) {
      var info = { missing: p.info && p.info.missing || 0 }, cv = null;
      try { cv = DHA.scene.toCanvas(p.scene, Object.assign({}, p.assets), job.width); } catch (e) { cv = null; }
      p.dispose();
      if (cv) { remember(job.key, { cv: cv, info: info }, job.ad); }
      job.done(cv, info);
    }, function () { job.done(null, { missing: 0 }); }).then(function () { busy = false; setTimeout(pump, 0); });
  }
  /* Draws a small picture of an ad into `holder`. Calls onInfo({missing}) when known. */
  function thumb(ad, holder, width, onInfo) {
    var key = cacheKey(ad, width), hit = cache[key];
    function put(cv, info) {
      if (!holder.isConnected) { return; }
      holder.innerHTML = '';
      if (cv) { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Preview of ' + (ad.title || 'the advertisement')); holder.appendChild(cv); } else { holder.innerHTML = '<span class="tpl-ph">Could not be drawn</span>'; }
      if (onInfo) { onInfo(info); }
    }
    if (hit) { put(hit.cv, hit.info); return; }
    var job = { ad: ad, holder: holder, width: width, key: key, done: put };
    var go = function () { queue.push(job); pump(); };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: '300px' });
      io.observe(holder);
    } else { go(); }
  }

  function when(ts) { return ts ? new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
  function styleName(id) { var s = T().style(id); return s ? s.name : id; }

  DHA.history = { thumb: thumb };

  DHA.views.history = function (root) {
    var P = DHA.property, X = DHA.exportCore, q = DHA.params();
    var F = { q: '', property: q.get('property') || '', format: '', style: '', edited: '', exported: '', sort: 'updated' };
    var state = { ads: [], props: {}, shown: [], missing: {}, dlg: null };

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">Advertisement history</div>' +
      '<h1 id="viewTitle" tabindex="-1">Your advertisements</h1>' +
      '<p id="hisLead">Every design you chose, kept on this device with its property details, style, photos, map and hand edits.</p></div>' +
      '<a class="btn btn-gold" href="#/generate">' + DHA.icon('sparkles', 18) + 'Generate new</a></div>' +
      '<div id="hisBody"><div class="muted" style="padding:24px 0">Loading…</div></div>';
    var body = DHA.$('#hisBody', root);

    function propTitle(id) { var p = state.props[id]; return p ? p.title : ''; }
    function lastExport(a) { return LC().lastExport(a); }

    function showError(err) {
      var msg = err && err.userMessage ? err.userMessage : DHA.dbMessages.unknown;
      body.innerHTML = '<div class="card card-pad"><h2 class="card-title">Your advertisements could not be loaded</h2><p class="muted" style="margin-top:6px">' + esc(msg) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" id="hisRetry">Try again</button></div>';
      DHA.$('#hisRetry', root).addEventListener('click', load);
    }

    function opt(v, label, cur) { return '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(label) + '</option>'; }
    function sel(id, label, options) { return '<div class="field"><label for="hisF-' + id + '">' + label + '</label><select class="input" id="hisF-' + id + '" data-f="' + id + '">' + options + '</select></div>'; }

    function controlsHtml() {
      var seenP = {}, props = [], seenS = {}, styles = [];
      state.ads.forEach(function (a) {
        if (!seenP[a.propertyId]) { seenP[a.propertyId] = 1; props.push({ id: a.propertyId, label: (propTitle(a.propertyId) || a.title || 'Property') + (state.props[a.propertyId] ? '' : ' (deleted)') }); }
        if (!seenS[a.styleId]) { seenS[a.styleId] = 1; styles.push(a.styleId); }
      });
      props.sort(function (a, b) { return a.label.localeCompare(b.label, 'en', { numeric: true }); });
      styles.sort(function (a, b) { return (T().style(a) ? T().style(a).num : 99) - (T().style(b) ? T().style(b).num : 99); });
      return '<div class="card card-pad inv-filters his-filters" role="search" aria-label="Search and filter advertisements">' +
        '<div class="field inv-search"><label for="hisF-q">Search</label><input class="input" id="hisF-q" data-f="q" type="search" placeholder="Title, style, phase, block, dealer" value="' + esc(F.q) + '" autocomplete="off"></div>' +
        sel('property', 'Property', opt('', 'All properties', F.property) + props.map(function (p) { return opt(p.id, p.label, F.property); }).join('')) +
        sel('format', 'Format', opt('', 'All formats', F.format) + T().FORMATS.map(function (f) { return opt(f.id, f.label + ' ' + f.w + '×' + f.h, F.format); }).join('')) +
        sel('style', 'Style', opt('', 'All styles', F.style) + styles.map(function (s) { return opt(s, (T().style(s) ? T().style(s).num + '. ' : '') + styleName(s), F.style); }).join('')) +
        sel('edited', 'Hand edits', opt('', 'Any', F.edited) + opt('yes', 'Edited by hand', F.edited) + opt('no', 'Not edited', F.edited)) +
        sel('exported', 'Exported', opt('', 'Any', F.exported) + opt('yes', 'Exported before', F.exported) + opt('no', 'Never exported', F.exported)) +
        sel('sort', 'Sort by', LC().AD_SORTS.map(function (s) { return opt(s.id, s.label, F.sort); }).join('')) +
        '<div class="inv-fbar"><p class="inv-count" id="hisCount" role="status" aria-live="polite"></p><button type="button" class="btn btn-ghost btn-sm" id="hisClear">' + DHA.icon('x', 14) + 'Clear filters</button></div></div>';
    }
    function isFiltered() { return !!(F.q || F.property || F.format || F.style || F.edited || F.exported); }

    function cardHtml(a) {
      var st = T().style(a.styleId), f = T().format(a.formatId), prop = state.props[a.propertyId], last = lastExport(a), nExp = (a.exports || []).length;
      var changed = prop && LC().propertyChanged(a.data, prop.data, P.sanitizeRaw);
      var badges = (a.edited ? '<span class="badge badge-gold">' + DHA.icon('pencil', 12) + 'Edited by hand</span>' : '') +
        (!prop ? '<span class="badge badge-danger" title="The property was deleted. This design keeps its own copy of the details, so it can still be previewed, edited and exported.">Property deleted</span>' : '') +
        (changed ? '<span class="badge badge-warning" title="The property was edited after this design was made. The design keeps the details it had. Regenerate to make designs from the new details.">Property changed since</span>' : '') +
        '<span class="badge" data-missing hidden></span>';
      var exp = last ? 'Last export: ' + esc(last.format.toUpperCase()) + ' ' + last.w + '×' + last.h + ' · ' + esc(DHA.timeAgo(last.at)) + (nExp > 1 ? ' · ' + nExp + ' exports' : '') : 'Never exported';
      var name = esc((a.title || 'Advertisement') + ', ' + (a.variationName || styleName(a.styleId)));
      return '<article class="card hist-card" data-id="' + esc(a.id) + '">' +
        '<button type="button" class="hist-thumb hist-' + esc(f.id) + '" data-act="preview" aria-label="Open a large preview of ' + name + '"><span class="tpl-ph">Drawing…</span></button>' +
        '<div class="hist-body"><h2 class="hist-title">' + esc(a.title || 'Advertisement') + '</h2>' +
        '<p class="hist-sub">' + esc((a.variation ? a.variation + ' · ' : '') + (a.variationName || '')) + '</p>' +
        '<p class="hist-sub">' + esc(st ? st.num + '. ' + st.name : a.styleId) + ' · ' + esc(f.label) + ' ' + f.w + '×' + f.h + '</p>' +
        '<div class="hist-badges">' + badges + '</div>' +
        '<p class="hist-meta">Created ' + esc(when(a.createdAt)) + ' · changed ' + esc(DHA.timeAgo(a.updatedAt)) + '</p>' +
        '<p class="hist-meta hist-exp' + (last ? '' : ' is-none') + '">' + exp + '</p>' +
        '<div class="hist-actions">' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="edit" aria-label="Edit ' + name + '">' + DHA.icon('pencil', 14) + 'Edit</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="export" aria-label="Export again ' + name + '">' + DHA.icon('download', 14) + 'Export again</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="preview" aria-label="Preview ' + name + '">' + DHA.icon('eye', 14) + 'Preview</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="regen" aria-label="Regenerate designs for ' + name + '"' + (prop ? '' : ' disabled title="The property was deleted, so new designs cannot be made from it."') + '>' + DHA.icon('rotate-cw', 14) + 'Regenerate</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="dup" aria-label="Duplicate ' + name + '">' + DHA.icon('copy', 14) + 'Duplicate</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-act="del" aria-label="Delete ' + name + '">' + DHA.icon('x', 14) + 'Delete</button>' +
        '</div></div></article>';
    }

    function paintList() {
      var list = DHA.$('#hisList', root), cnt = DHA.$('#hisCount', root);
      state.shown = LC().filterAds(state.ads, F, { styleName: styleName, propertyTitle: propTitle });
      cnt.textContent = isFiltered() ? 'Showing ' + state.shown.length + ' of ' + state.ads.length + (state.ads.length === 1 ? ' advertisement.' : ' advertisements.') : state.ads.length + (state.ads.length === 1 ? ' advertisement' : ' advertisements') + ' saved on this device.';
      DHA.$('#hisClear', root).hidden = !isFiltered();
      if (!state.shown.length) {
        list.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('history', 26) + '</div><h3>No advertisement matches</h3><p>Nothing saved fits these filters. Your advertisements are all still here.</p><button type="button" class="btn btn-outline btn-sm" id="hisClear2">Clear filters</button></div>';
        return;
      }
      list.innerHTML = '<div class="hist-grid">' + state.shown.map(cardHtml).join('') + '</div>';
      DHA.hydrateIcons && DHA.hydrateIcons(list);
      state.shown.forEach(function (a) {
        var card = DHA.$('[data-id="' + a.id + '"]', list); if (!card) { return; }
        var holder = DHA.$('.hist-thumb', card), badge = DHA.$('[data-missing]', card), w = a.formatId === 'story' ? 260 : a.formatId === 'square' ? 340 : 420;
        thumb(a, holder, w, function (info) {
          if (info && info.missing && badge) { badge.hidden = false; badge.className = 'badge badge-danger'; badge.textContent = info.missing + (info.missing === 1 ? ' picture missing' : ' pictures missing'); badge.title = 'A picture used by this design was removed from the Image Library. Open it in the editor to replace or delete the empty layer.'; }
        });
      });
    }

    function render() {
      if (!state.ads.length) {
        body.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('history', 26) + '</div><h3>No advertisements yet</h3>' +
          '<p>Open Generate Advertisement for a saved property and choose Select, Edit or Export on a design. It is kept here.</p>' +
          '<a class="btn btn-gold btn-sm" href="#/generate">' + DHA.icon('sparkles', 16) + 'Generate an advertisement</a></div>';
        return;
      }
      if (F.property && !state.ads.some(function (a) { return a.propertyId === F.property; })) { F.property = ''; }
      body.innerHTML = controlsHtml() + '<div id="hisList"></div>';
      DHA.hydrateIcons && DHA.hydrateIcons(body);
      paintList();
    }

    function load() {
      return Promise.all([DHA.ads.list(), DHA.properties.list().catch(function () { return []; })]).then(function (r) {
        state.ads = r[0]; state.props = {}; r[1].forEach(function (p) { state.props[p.id] = p; });
        render();
      }, showError);
    }
    function reload() {   // keep the filter boxes and keyboard focus
      var focusId = document.activeElement && document.activeElement.id;
      return Promise.all([DHA.ads.list(), DHA.properties.list().catch(function () { return []; })]).then(function (r) {
        state.ads = r[0]; state.props = {}; r[1].forEach(function (p) { state.props[p.id] = p; });
        render(); if (focusId) { var el = document.getElementById(focusId); if (el) { el.focus({ preventScroll: true }); } }
      }, showError);
    }

    /* ---------- actions ---------- */
    function find(id) { return state.ads.filter(function (a) { return a.id === id; })[0]; }
    function edit(a) { closeDlg(); DHA.navigate('editor', { ad: a.id }); }
    function exportAgain(a) {
      DHA.exporter.open({ ad: a, start: LC().startFrom(lastExport(a), X.PRESETS, X.SCALES), onDone: function () { reload(); } });
    }
    function regenerate(a) {
      if (!state.props[a.propertyId]) { DHA.toast('The property was deleted', 'New designs cannot be made without it. This design can still be edited and exported.', 'info'); return; }
      closeDlg(); DHA.settings.set(KEY_FORMAT, a.formatId); DHA.navigate('generate', { id: a.propertyId });
    }
    function duplicate(a) {
      DHA.ads.copy(a.id).then(function () { DHA.toast('Design duplicated', 'The copy is at the top of the list. The original is untouched.', 'success'); return reload(); },
        function (err) { DHA.toast('Could not duplicate', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
    }
    function remove(a) {
      var n = (a.exports || []).length;
      DHA.confirm({
        title: 'Delete this advertisement?',
        message: '“' + (a.title || 'Advertisement') + '” (' + (a.variationName || styleName(a.styleId)) + ', ' + T().format(a.formatId).label + ') is removed from your history' + (a.edited ? ', together with the changes you made by hand' : '') + (n ? ' and its export log' : '') + '. The property, its photos and the maps are not touched, and files you already exported stay where they are. This cannot be undone.',
        confirmText: 'Delete advertisement', cancelText: 'Keep it', danger: true
      }).then(function (yes) {
        if (!yes) { return; }
        return DHA.ads.remove(a.id).then(function () {
          try { DHA.settings.remove('editor.draft.' + a.id); } catch (e) { /* no draft */ }
          closeDlg(); DHA.toast('Advertisement deleted', '', 'success'); return reload();
        }, function (err) { DHA.toast('Could not delete', (err && err.userMessage) || DHA.dbMessages.unknown, 'error'); });
      });
    }

    /* ---------- preview ---------- */
    function closeDlg() { if (state.dlg) { try { state.dlg.close(); } catch (e) { /* already closed */ } } }
    function detailsHtml(a) {
      var prop = state.props[a.propertyId], s = P.summary(P.sanitizeRaw(a.data || {})), f = T().format(a.formatId), st = T().style(a.styleId), nPhotos = (a.photoIds || []).length;
      var rows = [
        ['Property', (a.title || '') + (prop ? '' : ' (deleted from the inventory)')],
        ['Location', s.location.join(' · ') || 'Not given'],
        ['Price', s.price ? P.formatPKR(s.price.amount) + (a.data && a.data.purpose === 'rent' ? ' / month' : '') : 'Not given'],
        ['Style', st ? st.num + '. ' + st.name : a.styleId],
        ['Format', f.label + ' ' + f.w + '×' + f.h],
        ['Photos', nPhotos ? nPhotos + ' from the Image Library, in the order chosen' : 'None chosen'],
        ['Map', a.data && a.data.phase && a.data.block ? 'Phase ' + a.data.phase + ', Block ' + a.data.block + ' (saved region is looked up when drawn)' : 'No block chosen'],
        ['Hand edits', a.edited ? 'Yes, saved with the design' : 'No'],
        ['Dealer', (a.data && a.data.dealerName) || 'Not given']
      ];
      var log = (a.exports || []).slice(0, 5).map(function (e) { return '<li>' + esc(e.format.toUpperCase()) + ' ' + e.w + '×' + e.h + ' · ' + esc(when(e.at)) + (e.file ? ' · ' + esc(e.file) : '') + '</li>'; }).join('');
      return '<dl class="hist-dl">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
        '<h3 class="hist-h3">Exports</h3>' + (log ? '<ul class="hist-log">' + log + '</ul>' : '<p class="hist-meta">Never exported.</p>');
    }
    function openPreview(id) {
      var idx = state.shown.map(function (a) { return a.id; }).indexOf(id); if (idx < 0) { return; }
      var d = document.createElement('dialog');
      d.className = 'dialog dialog-wide'; d.setAttribute('aria-labelledby', 'hpTitle');
      d.innerHTML = '<div class="dialog-body tpl-dlg"><div class="map-prev-head"><div><h2 class="dialog-title" id="hpTitle"></h2><p class="card-sub" id="hpSub"></p></div>' +
        '<button type="button" class="icon-btn" data-hp="close" aria-label="Close preview">' + DHA.icon('x', 18) + '</button></div>' +
        '<div class="hist-prev"><div class="tpl-dlg-stage" id="hpStage"></div><div class="hist-prev-side" id="hpSide"></div></div>' +
        '<div class="dialog-actions"><button type="button" class="btn btn-outline" data-hp="prev">' + DHA.icon('chevron-left', 16) + 'Previous</button>' +
        '<button type="button" class="btn btn-outline" data-hp="next">Next' + DHA.icon('chevron-right', 16) + '</button>' +
        '<button type="button" class="btn btn-outline" data-hp="export">' + DHA.icon('download', 16) + 'Export again</button>' +
        '<button type="button" class="btn btn-gold" data-hp="edit">' + DHA.icon('pencil', 16) + 'Edit</button></div></div>';
      document.body.appendChild(d); state.dlg = d;
      var stage = DHA.$('#hpStage', d), token = 0, pack = null;
      function show() {
        var a = state.shown[idx], st = T().style(a.styleId), f = T().format(a.formatId), my = ++token;
        DHA.$('#hpTitle', d).textContent = a.title || 'Advertisement';
        DHA.$('#hpSub', d).textContent = (a.variationName || '') + ' · ' + (st ? st.num + '. ' + st.name : a.styleId) + ' · ' + f.label;
        DHA.$('#hpSide', d).innerHTML = detailsHtml(a);
        stage.className = 'tpl-dlg-stage tpl-dlg-' + f.id; stage.innerHTML = '<span class="tpl-ph">Drawing…</span>';
        if (pack) { pack.dispose(); pack = null; }
        DHA.ads.sceneFor(a, { maxSide: 1400 }).then(function (p) {
          if (my !== token) { p.dispose(); return; }
          pack = p;
          try { var cv = DHA.scene.toCanvas(p.scene, Object.assign({}, p.assets), f.id === 'landscape' ? 1100 : 720); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', (a.title || 'Advertisement') + ' large preview'); stage.innerHTML = ''; stage.appendChild(cv); }
          catch (e) { stage.textContent = 'This design could not be drawn.'; }
          if (p.info && p.info.missing) { DHA.$('#hpSide', d).insertAdjacentHTML('afterbegin', '<p class="exp-note">' + DHA.icon('info', 16) + '<span>' + p.info.missing + (p.info.missing === 1 ? ' picture' : ' pictures') + ' of this design are no longer in the Image Library.</span></p>'); }
        }, function () { if (my === token) { stage.textContent = 'This design could not be drawn.'; } });
      }
      d.addEventListener('click', function (e) {
        var b = e.target.closest('[data-hp]'); if (!b) { return; }
        var a = b.getAttribute('data-hp'), n = state.shown.length;
        if (a === 'close') { d.close(); } else if (a === 'prev') { idx = (idx + n - 1) % n; show(); } else if (a === 'next') { idx = (idx + 1) % n; show(); }
        else if (a === 'edit') { edit(state.shown[idx]); } else if (a === 'export') { exportAgain(state.shown[idx]); }
      });
      d.addEventListener('keydown', function (e) { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') { return; } var n = state.shown.length; if (e.key === 'ArrowLeft') { idx = (idx + n - 1) % n; show(); } else if (e.key === 'ArrowRight') { idx = (idx + 1) % n; show(); } });
      d.addEventListener('mousedown', function (e) { if (e.target === d) { d.close(); } });
      d.addEventListener('close', function () { token++; if (pack) { pack.dispose(); pack = null; } state.dlg = null; if (d.parentNode) { d.parentNode.removeChild(d); } });
      d.showModal(); show();
    }

    /* ---------- events ---------- */
    var typing = null;
    body.addEventListener('input', function (e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-f') === 'q') { F.q = t.value; clearTimeout(typing); typing = setTimeout(paintList, 120); } });
    body.addEventListener('change', function (e) { var t = e.target, k = t.getAttribute && t.getAttribute('data-f'); if (k && t.tagName === 'SELECT') { F[k] = t.value; paintList(); } });
    body.addEventListener('click', function (e) {
      if (e.target.closest('#hisClear') || e.target.closest('#hisClear2')) {
        F.q = F.property = F.format = F.style = F.edited = F.exported = ''; render(); var qq = DHA.$('#hisF-q', root); if (qq) { qq.focus({ preventScroll: true }); } return;
      }
      var b = e.target.closest('button[data-act]'); if (!b || b.disabled) { return; }
      var card = b.closest('[data-id]'), a = card && find(card.getAttribute('data-id')); if (!a) { return; }
      var act = b.getAttribute('data-act');
      if (act === 'preview') { openPreview(a.id); } else if (act === 'edit') { edit(a); } else if (act === 'export') { exportAgain(a); }
      else if (act === 'regen') { regenerate(a); } else if (act === 'dup') { duplicate(a); } else if (act === 'del') { remove(a); }
    });

    return load();
  };
})();
