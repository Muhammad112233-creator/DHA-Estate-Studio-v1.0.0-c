/* ==========================================================================
   DHA Estate Studio - maps.js
   1. DHA.maps: the map repository on top of IndexedDB
        maps      one light record per map: name, phase, size, thumbnail
        mapFiles  the original file, stored separately so listing the library
                  never loads the large files
   2. The DHA Maps Library view (Stage 4): upload, organise, preview, edit
      details and delete. Cropping a block is Stage 5.

   Nothing here reads or guesses map content. A map is a file you chose, filed
   under the phase you chose.
   ========================================================================== */
(function () {
  'use strict';

  var DHA = (window.DHA = window.DHA || {});
  DHA.views = DHA.views || {};
  var C = function () { return DHA.mapsCore; };
  var esc = function (s) { return DHA.esc(s); };
  var SCHEMA = 1;

  /* ---------------- Repository ---------------- */
  function appError(kind, message) {
    var e = new Error(message);
    e.name = 'DHADatabaseError';
    e.kind = kind;
    e.userMessage = message;
    return e;
  }

  function phaseSort(a, b) {
    function rank(p) { return p === 'other' ? 99 : p === '' ? 100 : parseInt(p, 10); }
    var d = rank(a.phase) - rank(b.phase);
    if (d) { return d; }
    return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0;
  }

  var maps = {
    /* Stores a prepared map. `file` is the original File/Blob, `prep` the result of
       DHA.mapsCore.prepare(file), `meta` = { name, phase, note, fileName }.
       The record and its file are written in ONE transaction, so a map is never
       half-saved. */
    add: function (file, prep, meta) {
      var now = Date.now();
      var rec = {
        id: DHA.db.makeId(),
        schema: SCHEMA,
        createdAt: now,
        updatedAt: now,
        name: C().cleanName(meta.name) || C().nameFromFile(meta.fileName),
        phase: C().cleanPhase(meta.phase),
        note: C().cleanName(meta.note || '', 300),
        fileName: C().cleanName(meta.fileName || '', 200),
        kind: prep.kind,
        type: prep.type,
        mime: prep.mime,
        bytes: file.size,
        width: prep.width,
        height: prep.height,
        pageCount: prep.pageCount,
        thumb: prep.thumb,
        thumbWidth: prep.thumbWidth,
        thumbHeight: prep.thumbHeight
      };
      var blob = file.slice(0, file.size, prep.mime);   // normalise the type from the real content
      return DHA.db.run(['maps', 'mapFiles'], 'readwrite', function (tx) {
        tx.objectStore('maps').add(rec);
        tx.objectStore('mapFiles').add({ id: rec.id, blob: blob });
      }).then(function () { return rec; });
    },

    list: function () {
      return DHA.db.getAll('maps').then(function (rows) { return rows.sort(phaseSort); });
    },

    get: function (id) { return DHA.db.get('maps', id); },

    /* The original file as a Blob, or null if it is missing. */
    getFile: function (id) {
      return DHA.db.get('mapFiles', id).then(function (r) { return r ? r.blob : null; });
    },

    count: function () { return DHA.db.count('maps'); },

    /* Saved regions that were cut from this map (Stage 5 creates them). */
    regionCount: function (id) {
      return DHA.db.getAllFromIndex('regions', 'mapId', id).then(function (r) { return r.length; });
    },

    /* Changes name, phase and note only. The file is never touched. */
    update: function (id, patch) {
      return DHA.db.get('maps', id).then(function (rec) {
        if (!rec) { throw appError('notfound', 'That map no longer exists.'); }
        var name = C().cleanName(patch.name);
        if (!name) { throw appError('invalid', 'Give the map a name.'); }
        rec.name = name;
        rec.phase = C().cleanPhase(patch.phase);
        rec.note = C().cleanName(patch.note || '', 300);
        rec.updatedAt = Date.now();
        return DHA.db.put('maps', rec).then(function () { return rec; });
      });
    },

    /* What replacing this map's file would do to the block regions cut from it. */
    replaceImpact: function (id, prep) {
      return Promise.all([maps.get(id), DHA.regions.listByMap(id)]).then(function (r) {
        var old = r[0], regs = r[1];
        if (!old) { throw appError('notfound', 'That map no longer exists.'); }
        var orphaned = regs.filter(function (x) { return x.page > (prep.pageCount || 1); });
        return {
          regions: regs.length,
          orphaned: orphaned.length,
          shapeChanged: regs.length > 0 && C().aspectChanged(old.width, old.height, prep.width, prep.height) && old.kind === prep.kind
            || (regs.length > 0 && old.kind !== prep.kind)
        };
      });
    },

    /* Swaps the stored file (for example a sharper copy). The name, phase, note and every
       block region are kept; each region's thumbnail is redrawn from the new file; regions
       on pages the new file does not have are removed. All in one transaction. */
    replaceFile: function (id, file, prep) {
      return maps.get(id).then(function (old) {
        if (!old) { throw appError('notfound', 'That map no longer exists.'); }
        var next = {};
        Object.keys(old).forEach(function (k) { next[k] = old[k]; });
        next.kind = prep.kind; next.type = prep.type; next.mime = prep.mime; next.bytes = file.size;
        next.width = prep.width; next.height = prep.height; next.pageCount = prep.pageCount;
        next.thumb = prep.thumb; next.thumbWidth = prep.thumbWidth; next.thumbHeight = prep.thumbHeight;
        next.fileName = C().cleanName(file.name || '', 200); next.updatedAt = Date.now();
        var blob = file.slice(0, file.size, prep.mime);
        return DHA.regions.rethumb(next, blob).then(function (regs) {
          return DHA.db.run(['maps', 'mapFiles', 'regions'], 'readwrite', function (tx) {
            tx.objectStore('maps').put(next);
            tx.objectStore('mapFiles').put({ id: id, blob: blob });
            var rs = tx.objectStore('regions');
            regs.forEach(function (rg) { if (rg.page > next.pageCount) { rs.delete(rg.id); } else { rs.put(rg); } });
          });
        }).then(function () { return next; });
      });
    },

    /* Deletes the map, its file and any regions cut from it, all or nothing. */
    remove: function (id) {
      return DHA.db.run(['maps', 'mapFiles', 'regions'], 'readwrite', function (tx) {
        tx.objectStore('maps').delete(id);
        tx.objectStore('mapFiles').delete(id);
        var rs = tx.objectStore('regions');
        var req = rs.index('mapId').getAllKeys(id);
        req.onsuccess = function () { (req.result || []).forEach(function (k) { rs.delete(k); }); };
      });
    }
  };
  DHA.maps = maps;

  /* ---------------- Small helpers for the view ---------------- */
  function sizeText(m) {
    if (m.kind === 'pdf') {
      var inch = function (pt) { return Math.round(pt / 72 * 10) / 10; };
      return (m.pageCount > 1 ? m.pageCount + ' pages · ' : '1 page · ') + inch(m.width) + ' × ' + inch(m.height) + ' in';
    }
    return m.width + ' × ' + m.height + ' px';
  }
  function typeLabel(m) { return (C().TYPES[m.type] || {}).label || m.type; }

  var thumbUrls = [];
  function revokeThumbs() {
    thumbUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
    thumbUrls = [];
  }
  function thumbUrl(blob) {
    if (!blob) { return ''; }
    var u = URL.createObjectURL(blob);
    thumbUrls.push(u);
    return u;
  }

  function phaseOptions(selected, unsetText) {
    var h = '<option value=""' + (selected === '' ? ' selected' : '') + '>' + esc(unsetText || 'Phase not set') + '</option>';
    C().PHASES.forEach(function (p) {
      h += '<option value="' + p + '"' + (selected === p ? ' selected' : '') + '>Phase ' + p + '</option>';
    });
    h += '<option value="other"' + (selected === 'other' ? ' selected' : '') + '>Other area</option>';
    return h;
  }

  function errText(err, fallback) {
    return (err && err.userMessage) || fallback || DHA.dbMessages.unknown;
  }

  /* A file dropped outside the drop zone must not make the browser open it and
     leave the studio. Registered once. */
  var guardsOn = false;
  function installDropGuards() {
    if (guardsOn) { return; }
    guardsOn = true;
    function hasFiles(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') > -1; }
    window.addEventListener('dragover', function (e) { if (hasFiles(e)) { e.preventDefault(); } });
    window.addEventListener('drop', function (e) { if (hasFiles(e)) { e.preventDefault(); } });
    window.addEventListener('hashchange', revokeThumbs);
  }

  /* ---------------- Dialog shell ---------------- */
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

  /* ---------------- The view ---------------- */
  DHA.views.maps = function (root) {
    var params = DHA.params();
    if (params.get('map')) { return DHA.views.mapEditor(root, params.get('map'), params.get('region')); }
    installDropGuards();
    revokeThumbs();

    var state = { maps: [], regions: [], filter: 'all', tab: 'maps', q: '', busy: false, loadFailed: false };
    var lastPhase = DHA.settings.get('maps.uploadPhase', '');
    lastPhase = C().cleanPhase(lastPhase);

    root.innerHTML =
      '<div class="create-head"><div><div class="eyebrow">DHA Maps Library</div>' +
      '<h1 id="viewTitle" tabindex="-1">Your DHA maps</h1>' +
      '<p id="mapLead">Upload the maps you already own. Each is stored on this device and filed by DHA phase.</p></div>' +
      '<button type="button" class="btn btn-gold" id="mapPick">' + DHA.icon('upload', 18) + 'Add maps</button></div>' +

      '<div class="card card-pad map-drop" id="mapDrop">' +
        '<div class="map-drop-main">' +
          '<span class="map-drop-ic">' + DHA.icon('map', 26) + '</span>' +
          '<div><h2 class="card-title">Drop map files here</h2>' +
          '<p class="card-sub">PDF, PNG, JPG or WEBP. Up to ' + Math.round(C().MAX_BYTES / 1048576) + ' MB each. You can add many at once.</p></div>' +
        '</div>' +
        '<div class="field map-drop-phase"><label for="mapPhase">File new maps under</label>' +
          '<select class="input" id="mapPhase">' + phaseOptions(lastPhase, 'Phase not set (choose later)') + '</select></div>' +
        '<input type="file" id="mapFiles" accept="' + esc(C().ACCEPT) + '" multiple hidden>' +
      '</div>' +

      '<div class="map-report" id="mapReport" role="status" aria-live="polite" hidden></div>' +
      '<div class="map-toolbar">' +
        '<div class="seg" role="group" aria-label="Show">' +
          '<button type="button" class="seg-btn is-on" data-tab="maps" aria-pressed="true">Maps <span class="seg-count" id="cntMaps">0</span></button>' +
          '<button type="button" class="seg-btn" data-tab="regions" aria-pressed="false">Block regions <span class="seg-count" id="cntRegions">0</span></button>' +
        '</div>' +
        '<div class="search-field"><span class="search-field-ic">' + DHA.icon('search', 18) + '</span>' +
          '<input class="input" id="mapSearch" type="search" placeholder="Search maps and blocks" aria-label="Search maps and block regions" autocomplete="off"></div>' +
      '</div>' +
      '<div class="map-filters" id="mapFilters" role="group" aria-label="Filter by phase"></div>' +
      '<div id="mapBody"><div class="muted" style="padding:24px 0">Loading…</div></div>';

    var body = DHA.$('#mapBody', root);
    var lead = DHA.$('#mapLead', root);
    var report = DHA.$('#mapReport', root);
    var filters = DHA.$('#mapFilters', root);
    var drop = DHA.$('#mapDrop', root);
    var picker = DHA.$('#mapFiles', root);
    var phaseSel = DHA.$('#mapPhase', root);

    /* ----- rendering ----- */
    function counts() {
      var rows = state.tab === 'regions' ? state.regions : state.maps;
      var c = { all: rows.length };
      rows.forEach(function (m) { var k = m.phase === '' ? 'none' : m.phase; c[k] = (c[k] || 0) + 1; });
      return c;
    }

    function renderFilters() {
      var c = counts();
      if (!(state.tab === 'regions' ? state.regions : state.maps).length) { filters.innerHTML = ''; return; }
      var items = [['all', state.tab === 'regions' ? 'All blocks' : 'All maps']];
      C().PHASES.forEach(function (p) { items.push([p, 'Phase ' + p]); });
      items.push(['other', 'Other'], ['none', 'Not set']);
      filters.innerHTML = items.filter(function (it) { return it[0] === 'all' || c[it[0]]; }).map(function (it) {
        var on = state.filter === it[0];
        return '<button type="button" class="map-chip' + (on ? ' is-on' : '') + '" data-filter="' + it[0] + '" aria-pressed="' + on + '">' +
          esc(it[1]) + '<span>' + (c[it[0]] || 0) + '</span></button>';
      }).join('');
    }

    /* Search: the whole phrase as typed, or every word. Words of one or two characters
       ("d", "b", "6") must be a whole word, so "block d" does not match every "DHA". */
    function matches(text) {
      var q = state.q.trim().toLowerCase();
      if (!q || text.indexOf(q) > -1) { return true; }
      var tokens = text.split(/[^a-z0-9]+/);
      return q.split(/\s+/).every(function (w) { return w.length < 3 ? tokens.indexOf(w) > -1 : text.indexOf(w) > -1; });
    }
    function visible() {
      return state.maps.filter(function (m) {
        if (state.filter !== 'all' && (m.phase === '' ? 'none' : m.phase) !== state.filter) { return false; }
        return matches([m.name, m.note, m.fileName, C().phaseLabel(m.phase), 'phase ' + m.phase].join(' ').toLowerCase());
      });
    }
    function mapName(id) { var m = state.maps.filter(function (x) { return x.id === id; })[0]; return m ? m.name : 'Missing map'; }
    function visibleRegions() {
      return state.regions.filter(function (r) {
        if (state.filter !== 'all' && r.phase !== state.filter) { return false; }
        return matches([r.name, r.blockLabel, 'block ' + r.block, C().phaseLabel(r.phase), 'phase ' + r.phase, mapName(r.mapId)].join(' ').toLowerCase());
      });
    }
    function regionCountFor(id) { return state.regions.filter(function (r) { return r.mapId === id; }).length; }

    function card(m) {
      var url = thumbUrl(m.thumb);
      return '<li class="card map-card" data-id="' + esc(m.id) + '">' +
        '<button type="button" class="map-thumb" data-act="preview" data-id="' + esc(m.id) + '" aria-label="Preview ' + esc(m.name) + '">' +
          (url ? '<img src="' + url + '" alt="" width="' + (m.thumbWidth || 480) + '" height="' + (m.thumbHeight || 360) + '" loading="lazy">' : '<span class="map-nothumb">' + DHA.icon('map', 28) + '</span>') +
          '<span class="map-type">' + esc(typeLabel(m)) + '</span>' +
        '</button>' +
        '<div class="map-info">' +
          '<h3 class="map-name" title="' + esc(m.name) + '">' + esc(m.name) + '</h3>' +
          '<div class="map-badges"><span class="badge ' + (m.phase ? 'badge-gold' : 'badge-warning') + '">' + esc(C().phaseLabel(m.phase)) + '</span>' +
            (regionCountFor(m.id) ? '<span class="badge badge-success">' + regionCountFor(m.id) + (regionCountFor(m.id) === 1 ? ' block saved' : ' blocks saved') + '</span>' : '') + '</div>' +
          '<div class="map-meta">' + esc(sizeText(m)) + '</div>' +
          '<div class="map-meta">' + esc(DHA.formatBytes(m.bytes)) + ' · added ' + esc(DHA.timeAgo(m.createdAt)) + '</div>' +
          (m.note ? '<p class="map-note">' + esc(m.note) + '</p>' : '') +
        '</div>' +
        '<div class="map-actions">' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="crop" data-id="' + esc(m.id) + '">' + DHA.icon('crop', 16) + 'Crop blocks</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="preview" data-id="' + esc(m.id) + '">' + DHA.icon('eye', 16) + 'Preview</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="edit" data-id="' + esc(m.id) + '">' + DHA.icon('pencil', 16) + 'Details</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-act="delete" data-id="' + esc(m.id) + '">' + DHA.icon('trash-2', 16) + 'Delete</button>' +
        '</div></li>';
    }

    function regionCard(r) {
      var url = thumbUrl(r.thumb);
      return '<li class="card map-card region-card" data-id="' + esc(r.id) + '">' +
        '<button type="button" class="map-thumb" data-act="region-preview" data-id="' + esc(r.id) + '" aria-label="Preview ' + esc(r.name) + '">' +
          (url ? '<img src="' + url + '" alt="" width="' + (r.thumbWidth || 480) + '" height="' + (r.thumbHeight || 360) + '" loading="lazy">' : '<span class="map-nothumb">' + DHA.icon('map', 28) + '</span>') +
        '</button>' +
        '<div class="map-info">' +
          '<h3 class="map-name">' + esc(C().phaseLabel(r.phase).replace('Phase ', 'DHA Phase ')) + ' · ' + esc(r.blockLabel || C().blockLabel(r.block)) + '</h3>' +
          '<div class="map-meta">' + esc(r.name) + '</div>' +
          '<div class="map-meta">From ' + esc(mapName(r.mapId)) + (r.page > 1 ? ', page ' + r.page : '') + '</div>' +
        '</div>' +
        '<div class="map-actions">' +
          '<button type="button" class="btn btn-outline btn-sm" data-act="region-preview" data-id="' + esc(r.id) + '">' + DHA.icon('eye', 16) + 'Preview</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-act="region-open" data-id="' + esc(r.id) + '" data-map="' + esc(r.mapId) + '">' + DHA.icon('crop', 16) + 'Adjust</button>' +
          '<button type="button" class="btn btn-ghost btn-sm danger-text" data-act="region-delete" data-id="' + esc(r.id) + '">' + DHA.icon('trash-2', 16) + 'Delete</button>' +
        '</div></li>';
    }

    function renderTabs() {
      DHA.$('#cntMaps', root).textContent = state.maps.length;
      DHA.$('#cntRegions', root).textContent = state.regions.length;
      DHA.$$('[data-tab]', root).forEach(function (b) {
        var on = b.getAttribute('data-tab') === state.tab;
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    function renderRegions() {
      if (!state.regions.length) {
        lead.textContent = 'Saved block regions are found automatically when you advertise a property in that phase and block.';
        body.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('crop', 26) + '</div>' +
          '<h3>No block regions saved yet</h3><p>' + (state.maps.length
            ? 'Open a map with Crop blocks, draw a rectangle around a block and save it under its phase and block.'
            : 'Add a map first, then crop each block from it once.') + '</p>' +
          (state.maps.length ? '<button type="button" class="btn btn-gold btn-sm" data-act="crop" data-id="' + esc(state.maps[0].id) + '">' + DHA.icon('crop', 16) + 'Crop blocks from ' + esc(state.maps[0].name) + '</button>' : '') + '</div>';
        return;
      }
      var list = visibleRegions();
      lead.textContent = state.regions.length + (state.regions.length === 1 ? ' block region' : ' block regions') + ' saved. Each is found automatically by its phase and block.';
      body.innerHTML = list.length ? '<ul class="map-grid">' + list.map(regionCard).join('') + '</ul>'
        : '<div class="empty"><h3>No block regions match</h3><p>Try a different search or phase.</p></div>';
    }

    function render() {
      revokeThumbs();
      renderTabs();
      renderFilters();
      if (state.tab === 'regions') { renderRegions(); return; }
      if (!state.maps.length) {
        lead.textContent = 'Upload the maps you already own. Each is stored on this device and filed by DHA phase.';
        body.innerHTML = '<div class="empty"><div class="empty-ic">' + DHA.icon('map', 26) + '</div>' +
          '<h3>No maps yet</h3><p>Add a PDF or image of a DHA map. It stays on this computer and works offline. Then crop each block from it once.</p>' +
          '<button type="button" class="btn btn-gold btn-sm" data-act="pick">' + DHA.icon('upload', 16) + 'Add your first map</button></div>';
        return;
      }
      var list = visible();
      lead.textContent = state.maps.length + (state.maps.length === 1 ? ' map' : ' maps') + ' on this device. Use Crop blocks to save each block once.';
      body.innerHTML = list.length
        ? '<ul class="map-grid">' + list.map(card).join('') + '</ul>'
        : '<div class="empty"><h3>No maps match</h3><p>Try a different search or phase, or add a map.</p></div>';
    }

    function showLoadError(err) {
      state.loadFailed = true;
      body.innerHTML = '<div class="card card-pad"><h2 class="card-title">Your maps could not be loaded</h2>' +
        '<p class="muted" style="margin-top:6px">' + esc(errText(err)) + '</p>' +
        '<button type="button" class="btn btn-outline btn-sm" style="margin-top:16px" data-act="retry">Try again</button></div>';
    }

    function load() {
      return Promise.all([maps.list(), DHA.regions.list()]).then(function (r) {
        state.maps = r[0]; state.regions = r[1]; state.loadFailed = false;
        var pool = state.tab === 'regions' ? state.regions : state.maps;
        if (state.filter !== 'all' && !pool.some(function (m) { return (m.phase === '' ? 'none' : m.phase) === state.filter; })) { state.filter = 'all'; }
        render();
      }, showLoadError);
    }

    /* ----- upload ----- */
    function setBusy(b) {
      state.busy = b;
      drop.classList.toggle('is-busy', b);
      DHA.$('#mapPick', root).disabled = b;
      picker.disabled = b;
    }

    function showReport(rows, summary) {
      var okN = rows.filter(function (r) { return r.ok; }).length;
      var badN = rows.length - okN;
      report.hidden = false;
      report.className = 'map-report' + (badN ? ' has-problems' : ' is-good');
      report.innerHTML =
        '<div class="map-report-head"><b>' + esc(summary) + '</b>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="dismiss-report">Dismiss</button></div>' +
        '<ul>' + rows.map(function (r) {
          return '<li class="' + (r.ok ? 'is-ok' : 'is-bad') + '">' + DHA.icon(r.ok ? 'circle-check' : 'circle-alert', 16) +
            '<span><b>' + esc(r.name) + '</b> ' + esc(r.text) + '</span></li>';
        }).join('') + '</ul>';
    }

    function isDuplicate(file) {
      return state.maps.some(function (m) { return m.fileName === file.name && m.bytes === file.size; });
    }

    function addFiles(fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      if (!files.length || state.busy) { return Promise.resolve(); }
      var phase = C().cleanPhase(phaseSel.value);
      setBusy(true);
      var rows = [];
      var stop = false;

      // Sequential on purpose: one large PDF or image at a time keeps memory use low
      var chain = files.reduce(function (p, file) {
        return p.then(function () {
          if (stop) { rows.push({ ok: false, name: file.name, text: 'was not added because storage ran out earlier in this batch.' }); return; }
          lead.textContent = 'Reading ' + file.name + '…';
          var dupAsk = isDuplicate(file)
            ? DHA.confirm({ title: 'Add this map again?', message: '"' + file.name + '" (' + DHA.formatBytes(file.size) + ') is already in your library. Adding it again keeps both copies.', confirmText: 'Add anyway', cancelText: 'Skip it' })
            : Promise.resolve(true);
          return dupAsk.then(function (go) {
            if (!go) { rows.push({ ok: false, name: file.name, text: 'was skipped because it is already in the library.' }); return; }
            return C().prepare(file).then(function (prep) {
              if (!prep.ok) { rows.push({ ok: false, name: file.name, text: prep.message }); return; }
              return maps.add(file, prep, { name: C().nameFromFile(file.name), phase: phase, fileName: file.name }).then(function (rec) {
                rows.push({ ok: true, name: rec.name, text: 'added (' + typeLabel(rec) + ', ' + sizeText(rec) + ').' });
              }, function (err) {
                if (err && err.kind === 'quota') { stop = true; }
                rows.push({ ok: false, name: file.name, text: errText(err, 'could not be saved.') });
              });
            });
          });
        });
      }, Promise.resolve());

      return chain.then(function () {
        DHA.settings.set('maps.uploadPhase', phase);
        var okN = rows.filter(function (r) { return r.ok; }).length;
        var summary = okN + (okN === 1 ? ' map added' : ' maps added') + (rows.length - okN ? ', ' + (rows.length - okN) + ' not added' : '');
        showReport(rows, summary);
        if (okN) { DHA.toast(summary, '', rows.length - okN ? '' : 'success'); }
        else { DHA.toast('Nothing was added', 'See the list below for the reason.', 'error'); }
        return load();
      }).catch(function (err) {
        DHA.toast('Upload stopped', errText(err), 'error');
      }).then(function () { setBusy(false); picker.value = ''; });
    }

    /* ----- dialogs ----- */
    function openPreview(id) {
      var m = state.maps.filter(function (x) { return x.id === id; })[0];
      if (!m) { return; }
      var dlg = openDialog(
        '<div class="dialog-body map-prev">' +
          '<div class="map-prev-head"><div><h2 class="dialog-title">' + esc(m.name) + '</h2>' +
          '<p class="card-sub">' + esc(C().phaseLabel(m.phase)) + ' · ' + esc(typeLabel(m)) + ' · ' + esc(sizeText(m)) + '</p></div>' +
          '<button type="button" class="icon-btn" data-close aria-label="Close preview">' + DHA.icon('x', 20) + '</button></div>' +
          '<div class="map-prev-bar" id="prevBar" hidden>' +
            '<button type="button" class="btn btn-outline btn-sm" id="prevPrev" aria-label="Previous page">' + DHA.icon('chevron-left', 16) + '</button>' +
            '<span id="prevPage" aria-live="polite"></span>' +
            '<button type="button" class="btn btn-outline btn-sm" id="prevNext" aria-label="Next page">' + DHA.icon('chevron-right', 16) + '</button>' +
          '</div>' +
          '<div class="map-prev-stage" id="prevStage"><div class="muted">Loading…</div></div>' +
          '<p class="field-msg" id="prevMsg"></p>' +
        '</div>', 'dialog-wide');
      var stage = DHA.$('#prevStage', dlg);
      var msg = DHA.$('#prevMsg', dlg);
      var cleanup = [];
      var closed = false;
      dlg.addEventListener('close', function () {
        closed = true;
        cleanup.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
      });
      DHA.$('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });

      function fail(err) {
        if (closed) { return; }
        stage.innerHTML = '<div class="needs-note">' + DHA.icon('circle-alert', 18) + '<span>' + esc(errText(err, 'This map could not be shown.')) + '</span></div>';
      }

      maps.getFile(id).then(function (blob) {
        if (closed) { return; }
        if (!blob) { throw appError('notfound', 'The stored file for this map is missing. You can delete this entry and add the map again.'); }
        if (m.kind === 'image') {
          var url = URL.createObjectURL(blob);
          cleanup.push(function () { URL.revokeObjectURL(url); });
          var img = new Image();
          img.alt = m.name;
          img.className = 'map-prev-img';
          img.onerror = function () { fail(appError('unreadable', 'This image could not be shown. It may be damaged.')); };
          img.onload = function () { if (!closed) { msg.textContent = 'Shown to fit the window. The original file is stored unchanged.'; } };
          img.src = url;
          stage.innerHTML = '';
          stage.appendChild(img);
          return;
        }
        return C().openPdf(blob).then(function (pdf) {
          cleanup.push(function () { pdf.destroy(); });
          if (closed) { return; }
          var page = 1;
          var token = 0;
          var bar = DHA.$('#prevBar', dlg);
          var label = DHA.$('#prevPage', dlg);
          var prev = DHA.$('#prevPrev', dlg), next = DHA.$('#prevNext', dlg);
          bar.hidden = pdf.numPages < 2;
          function show() {
            var my = ++token;
            label.textContent = 'Page ' + page + ' of ' + pdf.numPages;
            prev.disabled = page <= 1; next.disabled = page >= pdf.numPages;
            stage.innerHTML = '<div class="muted">Rendering page ' + page + '…</div>';
            return pdf.render(page, C().PREVIEW_MAX).then(function (canvas) {
              if (closed || my !== token) { return; }
              canvas.className = 'map-prev-img';
              canvas.setAttribute('role', 'img');
              canvas.setAttribute('aria-label', m.name + ', page ' + page);
              stage.innerHTML = '';
              stage.appendChild(canvas);
              msg.textContent = 'Shown to fit the window. The original PDF is stored unchanged.';
            }, fail);
          }
          prev.addEventListener('click', function () { if (page > 1) { page--; show(); } });
          next.addEventListener('click', function () { if (page < pdf.numPages) { page++; show(); } });
          return show();
        });
      }).catch(fail);
    }

    function openEdit(id) {
      var m = state.maps.filter(function (x) { return x.id === id; })[0];
      if (!m) { return; }
      var dlg = openDialog(
        '<form class="dialog-body" id="mapForm" novalidate>' +
          '<h2 class="dialog-title">Map details</h2>' +
          '<p class="dialog-msg">Changing these never touches the stored file.</p>' +
          '<div class="field" style="margin-top:16px"><label for="mfName">Name</label>' +
            '<input class="input" id="mfName" maxlength="120" value="' + esc(m.name) + '" autocomplete="off">' +
            '<div class="field-msg" id="mfNameMsg"></div></div>' +
          '<div class="field" style="margin-top:14px"><label for="mfPhase">DHA phase</label>' +
            '<select class="input" id="mfPhase">' + phaseOptions(m.phase, 'Phase not set') + '</select></div>' +
          '<div class="field" style="margin-top:14px"><label for="mfNote">Note <span class="muted">(optional, only for you)</span></label>' +
            '<textarea class="input" id="mfNote" maxlength="300" rows="3">' + esc(m.note || '') + '</textarea></div>' +
          '<div class="map-replace"><div><b>Replace the map file</b><p class="muted">Use a sharper or corrected copy. Your name, phase, note and saved block regions are kept.</p></div>' +
            '<button type="button" class="btn btn-outline btn-sm" id="mfReplace">' + DHA.icon('upload', 16) + 'Choose new file…</button></div>' +
          '<div class="dialog-actions">' +
            '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
            '<button type="submit" class="btn btn-gold" id="mfSave">Save details</button>' +
          '</div></form>');
      var form = DHA.$('#mapForm', dlg);
      DHA.$('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
      DHA.$('#mfName', dlg).focus();
      DHA.$('#mfReplace', dlg).addEventListener('click', function () {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = C().ACCEPT;
        inp.addEventListener('change', function () {
          if (!inp.files || !inp.files[0]) { return; }
          dlg.close();
          replaceFlow(id, inp.files[0]);
        });
        inp.click();
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name = DHA.$('#mfName', dlg).value;
        var nameMsg = DHA.$('#mfNameMsg', dlg);
        if (!C().cleanName(name)) {
          nameMsg.textContent = 'Give the map a name.'; nameMsg.className = 'field-msg is-error';
          DHA.$('#mfName', dlg).focus();
          return;
        }
        var btn = DHA.$('#mfSave', dlg);
        btn.disabled = true;
        maps.update(id, { name: name, phase: DHA.$('#mfPhase', dlg).value, note: DHA.$('#mfNote', dlg).value }).then(function () {
          dlg.close();
          DHA.toast('Details saved', '', 'success');
          return load();
        }, function (err) {
          btn.disabled = false;
          nameMsg.textContent = errText(err); nameMsg.className = 'field-msg is-error';
        });
      });
    }

    function replaceFlow(id, file) {
      var m = state.maps.filter(function (x) { return x.id === id; })[0];
      if (!m) { return; }
      lead.textContent = 'Reading ' + file.name + '…';
      C().prepare(file).then(function (prep) {
        if (!prep.ok) { DHA.toast('The file was not replaced', prep.message, 'error'); render(); return; }
        return maps.replaceImpact(id, prep).then(function (impact) {
          var lines = ['"' + m.name + '" will use "' + file.name + '" (' + prep.label + ', ' + sizeText(prep) + ') instead of the current file. The old file is deleted.'];
          if (impact.regions) {
            lines.push(impact.regions + (impact.regions === 1 ? ' saved block region is kept' : ' saved block regions are kept') + ' and cut again from the new file at the same positions.');
            if (impact.shapeChanged) { lines.push('The new file has a different shape or type, so those positions may not line up with the blocks. Check each one afterwards.'); }
            if (impact.orphaned) { lines.push(impact.orphaned + ' of them are on pages the new file does not have and will be deleted.'); }
          }
          return DHA.confirm({ title: 'Replace this map file?', message: lines.join(' '), confirmText: 'Replace file', cancelText: 'Keep the current file', danger: !!(impact.orphaned || impact.shapeChanged) })
            .then(function (ok) {
              if (!ok) { render(); return; }
              return maps.replaceFile(id, file, prep).then(function () {
                DHA.toast('Map file replaced', '', 'success');
                return load();
              });
            });
        });
      }).catch(function (err) {
        DHA.toast('The file was not replaced', errText(err), 'error'); render();
      });
    }

    function previewRegion(id) {
      var r = state.regions.filter(function (x) { return x.id === id; })[0];
      if (!r) { return; }
      var dlg = openDialog('<div class="dialog-body map-prev"><div class="map-prev-head"><div><h2 class="dialog-title">' +
        esc(C().phaseLabel(r.phase).replace('Phase ', 'DHA Phase ')) + ' · ' + esc(r.blockLabel || C().blockLabel(r.block)) + '</h2>' +
        '<p class="card-sub">' + esc(r.name) + ' · from ' + esc(mapName(r.mapId)) + '</p></div>' +
        '<button type="button" class="icon-btn" data-close aria-label="Close preview">' + DHA.icon('x', 20) + '</button></div>' +
        '<div class="map-prev-stage" id="rpStage"><div class="muted">Drawing from the original map…</div></div></div>', 'dialog-wide');
      var closed = false;
      dlg.addEventListener('close', function () { closed = true; });
      DHA.$('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
      DHA.regions.render(id, 1600).then(function (res) {
        if (closed) { return; }
        res.canvas.className = 'map-prev-img'; res.canvas.setAttribute('role', 'img'); res.canvas.setAttribute('aria-label', r.name);
        var st = DHA.$('#rpStage', dlg); st.innerHTML = ''; st.appendChild(res.canvas);
      }).catch(function (err) {
        if (closed) { return; }
        DHA.$('#rpStage', dlg).innerHTML = '<div class="needs-note">' + DHA.icon('circle-alert', 18) + '<span>' + esc(errText(err)) + '</span></div>';
      });
    }

    function deleteRegion(id) {
      var r = state.regions.filter(function (x) { return x.id === id; })[0];
      if (!r) { return; }
      DHA.confirm({
        title: 'Delete this block region?',
        message: C().phaseLabel(r.phase).replace('Phase ', 'DHA Phase ') + ', ' + (r.blockLabel || C().blockLabel(r.block)) + ' ("' + r.name + '") will be removed. The map is kept. New advertisements will not find a map for this block until you save another region. Existing advertisements are not changed.',
        confirmText: 'Delete region', cancelText: 'Keep it', danger: true
      }).then(function (ok) {
        if (!ok) { return; }
        return DHA.regions.remove(id).then(function () { DHA.toast('Region deleted', '', 'success'); return load(); },
          function (err) { DHA.toast('Could not delete', errText(err), 'error'); });
      });
    }

    function confirmDelete(id) {
      var m = state.maps.filter(function (x) { return x.id === id; })[0];
      if (!m) { return; }
      maps.regionCount(id).catch(function () { return 0; }).then(function (n) {
        var extra = n ? ' It also removes ' + n + (n === 1 ? ' saved block region' : ' saved block regions') + ' cut from this map.' : '';
        return DHA.confirm({
          title: 'Delete this map?',
          message: '"' + m.name + '" and its stored file will be removed from this device.' + extra + ' This cannot be undone. Properties and advertisements are not changed.',
          confirmText: 'Delete map', cancelText: 'Keep it', danger: true
        });
      }).then(function (ok) {
        if (!ok) { return; }
        return maps.remove(id).then(function () {
          DHA.toast('Map deleted', '"' + m.name + '" was removed.', 'success');
          return load();
        }, function (err) { DHA.toast('Could not delete', errText(err), 'error'); });
      });
    }

    /* ----- events ----- */
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act],[data-filter],[data-tab]') : null;
      if (!t) { return; }
      var f = t.getAttribute('data-filter');
      if (f) { state.filter = f; render(); return; }
      var tab = t.getAttribute('data-tab');
      if (tab) { if (tab !== state.tab) { state.tab = tab; state.filter = 'all'; render(); } return; }
      var act = t.getAttribute('data-act'), id = t.getAttribute('data-id');
      if (act === 'pick') { picker.click(); }
      else if (act === 'retry') { load(); }
      else if (act === 'preview') { openPreview(id); }
      else if (act === 'edit') { openEdit(id); }
      else if (act === 'delete') { confirmDelete(id); }
      else if (act === 'crop') { DHA.navigate('maps', { map: id }); }
      else if (act === 'region-open') { DHA.navigate('maps', { map: t.getAttribute('data-map'), region: id }); }
      else if (act === 'region-preview') { previewRegion(id); }
      else if (act === 'region-delete') { deleteRegion(id); }
      else if (act === 'dismiss-report') { report.hidden = true; }
    });
    DHA.$('#mapPick', root).addEventListener('click', function () { picker.click(); });
    DHA.$('#mapSearch', root).addEventListener('input', function (e) { state.q = e.target.value; if (!state.loadFailed) { render(); } });
    picker.addEventListener('change', function () { addFiles(picker.files); });
    phaseSel.addEventListener('change', function () { DHA.settings.set('maps.uploadPhase', C().cleanPhase(phaseSel.value)); });

    ['dragenter', 'dragover'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) { e.preventDefault(); if (!state.busy) { drop.classList.add('is-over'); } });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      drop.addEventListener(ev, function (e) {
        if (ev === 'dragleave' && drop.contains(e.relatedTarget)) { return; }
        drop.classList.remove('is-over');
      });
    });
    drop.addEventListener('drop', function (e) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { addFiles(e.dataTransfer.files); }
    });

    return load();
  };
})();
